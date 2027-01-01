"use strict";

// FAZ18 — çift dilli içerik seçici kısayolu (uygulama anında aktif dil).
function i18nApiPick(value) {
  return globalThis.YeniUfuklarData.i18n.pick(value);
}

function i18nApiT(key) {
  return globalThis.YeniUfuklarData.i18n.t(key);
}

// Performans ölçümü (FAZ 8): render/tarihçe süreleri ve sayaçlar.
// Konsolda: YeniUfuklarData.perf
const perfStats = {
  renders: 0,
  lastRenderMs: 0,
  lastHistoryMs: 0,
  historyDraws: 0,
};
globalThis.YeniUfuklarData.perf = perfStats;
// Tarihçe sparkline imzası: içerik değişmedikçe yeniden çizilmez.
let historySignature = null;
let lastMoneyTextKey = null;
let historyDrawAt = 0;
// Liderlik tablosu imzası: sıra/skor değişmedikçe yeniden çizilmez.

// 0.25.0 — ülke kartında nüfus, istikrar ve güçlü yan; önceden yalnız başkent
// yazıyordu, oysa metin "her ülke farklı kaynaklarla başlar" diyordu.
function countryStrength(country) {
  const keys = ["industry", "farms", "labs", "power"];
  let best = keys[0];
  for (const key of keys)
    if ((Number(country[key]) || 0) > (Number(country[best]) || 0)) best = key;
  return best;
}

// 0.95.0 — madde 56: nüfus verisi Türkçe yazılı ("1,43 milyar");
// İngilizcede "1.43 billion".
function populationText(text) {
  const raw = String(text ?? "");
  if (globalThis.YeniUfuklarData?.i18n?.getLang?.() !== "en") return raw;
  return raw
    .replace(/(\d),(\d)/g, "$1.$2")
    .replace(/milyar/g, "billion")
    .replace(/milyon/g, "million");
}

function renderCountryPicker() {
  const t = (key) => globalThis.YeniUfuklarData.i18n?.t(key) ?? key;
  elements.countryPicker.innerHTML = countries
    .map(
      (country) => `
    <button class="country-option" type="button" data-country="${country.id}" aria-pressed="false">
      <span class="option-flag" aria-hidden="true">${escapeHtml(country.flag)}</span>
      <span class="option-copy"><strong>${escapeHtml(country.shortName)}</strong><small>${escapeHtml(country.capital)}</small><small class="option-facts">${escapeHtml(
        t("setup.facts")
          .replace("{p}", populationText(country.population))
          .replace("{s}", String(country.stability))
          .replace("{g}", t(`setup.str.${countryStrength(country)}`)),
      )}</small></span>
      <span class="option-dot" aria-hidden="true"></span>
    </button>
  `,
    )
    .join("");
}

function chooseCountry(id) {
  const country = countryById(id);
  if (!country) return;
  selectedCountryId = id;
  globalThis.YeniUfuklarData.theme?.setPalette(id);
  elements.countryPicker
    .querySelectorAll(".country-option")
    .forEach((button) => {
      const selected = button.dataset.country === id;
      button.classList.toggle("selected", selected);
      button.setAttribute("aria-pressed", String(selected));
    });
  elements.startButton.disabled = false;
  const startTemplate =
    globalThis.YeniUfuklarData.i18n?.t("action.startWith") ??
    "%s ile ba\u015fla";
  elements.startButton.innerHTML = `${escapeHtml(startTemplate.replace("%s", country.shortName))} <span aria-hidden="true">→</span>`;
  document.querySelectorAll(".map-marker").forEach((marker) => {
    marker.classList.toggle("selected", marker.dataset.country === id);
  });
}

// 0.26.0: savaş tarafının adı oyunun kendi ülke verisinden (eski kayıtlarda
// "Oyuncu" / "United States" yazıyordu).
function warSideLabel(side) {
  if (!side) return "";
  return (
    globalThis.YeniUfuklarData.war?.sideName?.(
      state,
      side.countryId,
      side.iso,
    ) || side.name
  );
}

function setDialog(open) {
  if (open) {
    if (state) elements.dialogClose.hidden = false;
    selectedCountryId = state?.countryId ?? null;
    if (selectedCountryId) chooseCountry(selectedCountryId);
    else {
      elements.startButton.disabled = true;
      elements.startButton.textContent = i18nApiT("setup.pickCountry");
      document.querySelectorAll(".country-option").forEach((button) => {
        button.classList.remove("selected");
        button.setAttribute("aria-pressed", "false");
      });
    }
    void renderContinueCard();
    elements.setup.showModal();
  } else if (elements.setup.open) {
    elements.setup.close();
  }
}

// 0.29.0 — açılış ekranında "Devam et": süren oyun ya da son kaydın
// ülkesi, günü ve yılı. Oyun sürüyorsa pencereyi kapatır, yoksa kaydı yükler.
async function renderContinueCard() {
  const box = document.getElementById("setup-continue");
  const meta = document.getElementById("continue-meta");
  if (!box || !meta) return;
  let info = null;
  if (state && !state.ended) {
    info = { countryId: state.countryId, day: state.day, live: true };
  } else {
    try {
      const raw = await readSave(SINGLE_SLOT);
      const parsed = raw ? JSON.parse(raw) : null;
      const saved = parsed?.state;
      if (saved && !saved.ended && saved.countryId)
        info = { countryId: saved.countryId, day: saved.day, live: false };
    } catch {
      info = null;
    }
  }
  if (!info) {
    box.hidden = true;
    return;
  }
  const country = countryById(info.countryId);
  const day = Math.max(1, Number(info.day) || 1);
  const year = Math.floor((day - 1) / 365) + 1;
  meta.textContent = `${country?.flag ?? ""} ${country?.shortName ?? info.countryId} · ${tl("Gün", "Day")} ${day} · ${tl(`${year}. yıl`, `year ${year}`)}`;
  box.dataset.live = info.live ? "1" : "0";
  box.hidden = false;
}

function selectRegion(regionId) {
  if (!state) return;
  const region = state.regions.find((entry) => entry.id === regionId);
  if (!region) return;
  state.selectedRegion = region.id;
  // Yatırım bedelleri bölge uzmanlığına göre değişir; hepsi yeniden çizilir.
  render();
}

function renderRegions() {
  if (!state) {
    elements.regionList.innerHTML = `<div class="leaderboard-empty">${tl("Bölgeleri yönetmek için ülkeni seç.", "Pick your country to manage regions.")}</div>`;
    return;
  }
  elements.regionList.innerHTML = state.regions
    .map((region) => {
      const count = Object.values(region.buildings).reduce(
        (total, buildings) => total + buildings,
        0,
      );
      const def = regions.find((entry) => entry.id === region.id);
      const pick = globalThis.YeniUfuklarData.i18n.pick;
      const name = def?.label ? pick(def.label) : region.name;
      const place =
        globalThis.YeniUfuklarData.regionPlaces?.[state.countryId]?.[region.id];
      const about = place
        ? pick(place)
        : def?.about
          ? pick(def.about)
          : region.description;
      const specialty = (def?.specialty ?? [])
        .map((id) => globalThis.YeniUfuklarData.projects?.[id]?.name)
        .filter(Boolean)
        .map((n) => pick(n))
        .join(", ");
      const specText = specialty
        ? tl(
            `Uzmanlık: ${specialty} burada %15 ucuz`,
            `Specialty: ${specialty} 15% cheaper here`,
          )
        : "";
      return `<button type="button" class="region-card${region.id === state.selectedRegion ? " active" : ""}" data-region="${escapeHtml(region.id)}" aria-pressed="${region.id === state.selectedRegion}">
      <span class="region-symbol" aria-hidden="true">${escapeHtml(def?.icon ?? "⌖")}</span>
      <span><strong>${escapeHtml(name)}</strong><small>${escapeHtml(about)}</small>${specText ? `<small class="region-specialty">${escapeHtml(specText)}</small>` : ""}</span>
      <span class="region-buildings">${count} ${tl("yatırım", "projects")}</span>
    </button>`;
    })
    .join("");
  renderRegionMap();
  const selected = state.regions.find(
    (region) => region.id === state.selectedRegion,
  );
  const selDef = regions.find((entry) => entry.id === selected?.id);
  const balanceFactor =
    globalThis.YeniUfuklarData.regionRules?.balanceFactor?.(state) ?? 1;
  const balanced = balanceFactor > 1;
  // 0.36.0 — kalabalık bölgede yatırım pahalanır; ekranda söylenir.
  const crowd =
    globalThis.YeniUfuklarData.regionRules?.crowdFactor?.(state) ?? 1;
  const crowdText =
    crowd > 1
      ? ` · ${tl(
          `Bu bölge kalabalık: yatırım %${Math.round((crowd - 1) * 100)} pahalı, öteki bölgeler değil`,
          `This region is crowded: projects cost ${Math.round((crowd - 1) * 100)}% more here, not elsewhere`,
        )}`
      : "";
  elements.regionSelection.innerHTML = `${tl("Seçili bölge", "Selected region")}: <strong>${escapeHtml(
    selDef?.label
      ? globalThis.YeniUfuklarData.i18n.pick(selDef.label)
      : (selected?.name ?? tl("Başkent bölgesi", "Capital region")),
  )}</strong> · ${escapeHtml(
    balanced
      ? balanceFactor >= 1.08
        ? tl("Dengeli kalkınma: gelir +%8", "Balanced development: income +8%")
        : tl(
            "Dengeli kalkınma: gelir +%5 (25'er yatırımda +%8)",
            "Balanced development: income +5% (+8% at 25 each)",
          )
      : tl(
          "Üç bölgede de 10 yatırım olunca gelir +%5",
          "10 projects in all three regions gives income +5%",
        ),
  )}${escapeHtml(crowdText)}`;
}

// 0.31.0 — bölge haritası: üç bölge ülke biçiminde yan yana; renk
// yoğunluğu yatırım sayısını, kalın çizgi seçili bölgeyi gösterir. Bölgeye
// tıklayınca yatırımlar oraya gider.
const REGION_MAP_SHAPES = {
  north: "M14 12 L150 6 L292 14 L300 58 L160 66 L8 56 Z",
  capital: "M8 60 L160 70 L300 62 L296 110 L150 118 L12 108 Z",
  south: "M12 112 L150 122 L296 114 L284 160 L150 172 L22 158 Z",
};
const REGION_MAP_LABEL_Y = { north: 36, capital: 90, south: 142 };
function renderRegionMap() {
  const box = document.getElementById("region-map");
  if (!box || !state) return;
  const data = globalThis.YeniUfuklarData;
  const pick = data.i18n.pick;
  const counts = Object.fromEntries(
    state.regions.map((r) => [
      r.id,
      Object.values(r.buildings ?? {}).reduce(
        (t, n) => t + (Number(n) || 0),
        0,
      ),
    ]),
  );
  const max = Math.max(1, ...Object.values(counts));
  const parts = ["north", "capital", "south"]
    .filter((id) => REGION_MAP_SHAPES[id] && id in counts)
    .map((id) => {
      const place = data.regionPlaces?.[state.countryId]?.[id];
      const def = regions.find((r) => r.id === id);
      const name = place ? pick(place) : def?.label ? pick(def.label) : id;
      const share = (0.15 + 0.7 * (counts[id] / max)).toFixed(2);
      const active = id === state.selectedRegion;
      return `<g class="region-zone${active ? " active" : ""}" data-region="${id}" role="button" tabindex="0" aria-pressed="${active}" aria-label="${escapeHtml(`${name} · ${counts[id]}`)}"><path d="${REGION_MAP_SHAPES[id]}" fill-opacity="${share}"/><text x="150" y="${REGION_MAP_LABEL_Y[id]}" text-anchor="middle">${escapeHtml(name)} · ${counts[id]}</text></g>`;
    })
    .join("");
  const html = `<svg viewBox="0 0 308 178" class="region-map-svg" aria-label="${escapeHtml(tl("Bölge haritası", "Region map"))}">${parts}</svg>`;
  if (box.innerHTML !== html) box.innerHTML = html;
}

function renderResearch() {
  const i18nApi = globalThis.YeniUfuklarData.i18n;
  const i18nEmpty = () => i18nApi.t("sci.empty");
  const i18nLevel0 = () => i18nApi.t("sci.level0");
  const i18nLevel = (a, b) =>
    i18nApi.t("sci.level").replace("{a}", String(a)).replace("{b}", String(b));
  if (!state) {
    elements.researchList.innerHTML = `<div class="leaderboard-empty">${escapeHtml(
      i18nEmpty(),
    )}</div>`;
    elements.researchLevel.textContent = i18nLevel0();
    return;
  }
  // 0.24.0 — sayaç araştırma sayısıdır; teknoloji seviyesi ayrı yazılır
  // (eskiden ikisi de "Seviye" diyordu: Araştırma 7/12, Devlet 346).
  // 0.59.0 — payda alınabilecek konulardır (kapalı dal ve gelmemiş çağ
  // sayılmaz).
  const progress = globalThis.YeniUfuklarData.research?.progressCount?.(
    state,
    (topic) => researchEraOpen(state, topic),
  ) ?? { done: state.researched.length, total: researchTopics.length };
  elements.researchLevel.textContent = i18nLevel(
    progress.done,
    progress.total,
  ).replace("{t}", String(Math.round(Number(state.tech) || 0)));
  const researchApi = globalThis.YeniUfuklarData.research;
  const i18n = globalThis.YeniUfuklarData.i18n;
  const depthOf = (topic) => {
    let depth = 0;
    let current = topic;
    while (current.prerequisite) {
      const parent = researchTopics.find(
        (entry) => entry.id === current.prerequisite,
      );
      if (!parent) break;
      depth += 1;
      current = parent;
    }
    return depth;
  };
  const renderCard = (topic) => {
    const complete = state.researched.includes(topic.id);
    const hasPartner = researchApi.branchPartner(topic.id) !== null;
    // 0.26.0: ön koşulu kapanmış bir dalda kalan konu da kalıcı kilitlidir
    // (eskiden "Ön koşul: …" yazıp sonsuza dek bekliyordu).
    const prereqDead =
      !complete &&
      Boolean(topic.prerequisite) &&
      !state.researched.includes(topic.prerequisite) &&
      researchApi.branchLocked(topic.prerequisite, state.researched);
    const branchLocked =
      !complete &&
      (researchApi.branchLocked(topic.id, state.researched) || prereqDead);
    const unlocked =
      !topic.prerequisite || state.researched.includes(topic.prerequisite);
    // 0.47.0 — çağ konuları çağına gelince açılır; bedeli üretimle büyür.
    const eraOpen = researchEraOpen(state, topic);
    const price = researchCostOf(state, topic);
    const missingScience = Math.max(0, price.science - state.science);
    const missingMoney = Math.max(0, price.money - state.money);
    const affordable = missingScience === 0 && missingMoney === 0;
    const classes = ["research-card"];
    if (complete) classes.push("complete");
    if (branchLocked) classes.push("branch-locked");
    if (complete && hasPartner) classes.push("branch-chosen");
    const badge =
      complete && hasPartner
        ? `<span class="branch-badge">${escapeHtml(i18n.t("sci.branchChosen"))}</span>`
        : "";
    // Madde4 — basılamayan düğme ASLA "Araştır" yazmaz: neden kapalı olduğunu
    // ve kaç bilim/hazine eksik olduğunu düğmede ve satırda gösterir.
    const prereqName = topic.prerequisite
      ? i18n.pick(
          researchTopics.find((entry) => entry.id === topic.prerequisite)
            ?.name ?? { tr: "", en: "" },
        )
      : "";
    const fill = (key, value) =>
      i18n.t(key).replace("{n}", String(value)).replace("{m}", String(value));
    let reasonKey = "";
    let reasonText = "";
    if (complete) {
      reasonKey = "sci.complete";
      reasonText = i18n.t("sci.complete");
    } else if (branchLocked && prereqDead) {
      reasonKey = "sci.branchLocked";
      reasonText = fill("sci.prereqLocked", prereqName);
    } else if (branchLocked) {
      reasonKey = "sci.branchLocked";
      reasonText = i18n.t("sci.branchLocked");
    } else if (!eraOpen) {
      reasonKey = "sci.era";
      reasonText = i18n.t(`sci.era.${topic.era}`);
    } else if (!unlocked) {
      reasonKey = "sci.needPrereq";
      reasonText = fill("sci.needPrereq", prereqName);
    } else if (missingScience > 0) {
      reasonKey = "sci.needScience";
      reasonText = fill("sci.needScience", missingScience);
      // 0.62.0 — çağ konusu için bilim biriktiriliyor.
      if (topic.era && price.science === eraScienceTarget(state))
        reasonText += ` · ${i18n.t("sci.saving")}`;
    } else if (missingMoney > 0) {
      reasonKey = "sci.needMoney";
      reasonText = fill("sci.needMoney", formatMoney(missingMoney));
    } else if (state.ended) {
      reasonKey = "sci.ended";
      reasonText = i18n.t("sci.ended");
    }
    const disabled =
      complete ||
      branchLocked ||
      !eraOpen ||
      !unlocked ||
      !affordable ||
      state.ended;
    // Düğme etiketi: basılamıyorsa nedenin kendisi (yalnızca gerçekten
    // basılabilirken "Araştır").
    const buttonLabel = disabled ? reasonText : i18n.t("sci.research");
    // Satırda yalnız düğmedeki nedenden farklı eksik bilim/hazine görünür.
    // 0.24.0 — bitmiş ya da dalı kilitli kartta eksik bilim/hazine yazılmaz.
    const shortfall =
      disabled && !complete && !branchLocked
        ? [
            reasonKey === "sci.needScience"
              ? ""
              : missingScience > 0
                ? fill("sci.needScience", missingScience)
                : "",
            reasonKey === "sci.needMoney"
              ? ""
              : missingMoney > 0
                ? fill("sci.needMoney", formatMoney(missingMoney))
                : "",
          ]
            .filter(Boolean)
            .join(" · ")
        : "";
    // Madde-C — ana neden YALNIZ düğmede yazar (eskiden kartta da tekrar
    // ediyordu). Satırda yalnızca düğmedekinden farklı ek eksik görünür
    // (ör. düğme "12 bilim eksik", satır "40 hazine eksik").
    const reasonHtml =
      disabled && shortfall
        ? `<em class="research-reason" data-reason="extra">${escapeHtml(shortfall)}</em>`
        : "";
    return `<div class="${classes.join(" ")}">
      <span class="research-icon" aria-hidden="true">${escapeHtml(topic.icon)}</span>
      <span><strong>${escapeHtml(i18n.pick(topic.name))}</strong><small>${escapeHtml(i18n.pick(topic.description))} · ${escapeHtml(formatNumber(price.science))} ${escapeHtml(i18n.t("res.sciUnit"))} / ${escapeHtml(formatMoney(price.money))}</small>${badge}${reasonHtml}</span>
      <button type="button" data-research="${escapeHtml(topic.id)}" data-reason="${escapeHtml(reasonKey)}" ${disabled ? 'disabled aria-disabled="true"' : ""} title="${escapeHtml(reasonText)}">${escapeHtml(buttonLabel)}</button>
    </div>`;
  };
  const tiers = new Map();
  for (const topic of researchTopics) {
    const depth = topic.era ? `era-${topic.era}` : depthOf(topic);
    if (!tiers.has(depth)) tiers.set(depth, []);
    tiers.get(depth).push(topic);
  }
  const renderTier = (depth, topics) => {
    // 0.94.0 — Ö27: Yapay zekâ çağı katmanı çağ gelene kadar tek satır;
    // kilitli üç kart sayfada ~25 düğüm tutuyordu (final.js DOM bütçesi).
    if (
      depth === "era-yapayzeka" &&
      !globalThis.YeniUfuklarData.config?.eraReached?.(state.day, "yapayzeka")
    )
      return `<div class="research-tier" data-tier="${depth}">
      <span class="tier-label">${escapeHtml(i18n.t(`sci.tier.${depth}`))}</span>
      <p class="research-repeat-note">${escapeHtml(i18n.t("sci.era.yapayzeka"))}</p>
    </div>`;
    const used = new Set();
    const parts = [];
    for (const topic of topics) {
      if (used.has(topic.id)) continue;
      const partnerId = researchApi.branchPartner(topic.id);
      const partner =
        partnerId && topics.find((entry) => entry.id === partnerId);
      if (partner) {
        used.add(topic.id);
        used.add(partner.id);
        parts.push(
          `<div class="branch-group"><span class="branch-label">⑂ ${escapeHtml(i18n.t("sci.branchLabel"))}</span><div class="branch-cards">${renderCard(topic)}${renderCard(partner)}</div></div>`,
        );
      } else {
        used.add(topic.id);
        parts.push(renderCard(topic));
      }
    }
    const tierKey =
      typeof depth === "string" ? `sci.tier.${depth}` : `sci.tier${depth}`;
    return `<div class="research-tier" data-tier="${depth}">
      <span class="tier-label">${escapeHtml(i18n.t(tierKey))}</span>
      <div class="tier-cards">${parts.join("")}</div>
    </div>`;
  };
  elements.researchList.innerHTML = `${renderResearchSettings()}<div class="research-tree">${[
    ...tiers.entries(),
  ]
    .sort((a, b) => {
      // 0.94.0 — çağ katmanları çağ sırasıyla (Dijital, Uzay, Yapay zekâ).
      const eras = globalThis.YeniUfuklarData.config?.ERAS ?? [];
      const rank = (k) =>
        String(k).startsWith("era-")
          ? 100 + eras.findIndex((e) => `era-${e.id}` === k)
          : Number(k);
      return rank(a[0]) - rank(b[0]);
    })
    .map(([depth, topics]) => renderTier(depth, topics))
    .join("")}${renderRepeatables()}</div>`;
}

// 0.91.0 — Ö43 araştırma kuyruğu (tek onay kutusu) ve Ö29 bilim kurumu
// (ağaç bitince fazla bilimin nereye gideceği).
function renderResearchSettings() {
  const i18n = globalThis.YeniUfuklarData.i18n;
  const on = state.autoResearch === true;
  const queue = `<label title="${escapeHtml(i18n.t("sci.queueTitle"))}"><input type="checkbox" data-auto-research${on ? " checked" : ""}${state.ended ? " disabled" : ""}><span>${escapeHtml(i18n.t("sci.queue"))}</span></label>`;
  if (!researchTreeDone())
    return `<div class="research-settings">${queue}</div>`;
  const use = scienceUseOf(state);
  const daily = Math.max(0, Number(ratesFor(state).science) || 0);
  const money = scienceUseYield(state, "money", daily);
  const monthly = Math.round(scienceUseYield(state, "stability", daily) * 30);
  const option = (id, text) =>
    `<option value="${id}"${use === id ? " selected" : ""}>${escapeHtml(text)}</option>`;
  const select = `<label title="${escapeHtml(i18n.t("sci.useTitle"))}"><span>${escapeHtml(i18n.t("sci.use"))}</span><select data-science-use${state.ended ? " disabled" : ""}>${option("tech", i18n.t("sci.use.tech"))}${option(
    "money",
    i18n.t("sci.use.money").replace("{n}", formatMoney(money, { short: true })),
  )}${option(
    "stability",
    i18n.t("sci.use.stability").replace("{n}", String(monthly)),
  )}</select></label>`;
  return `<div class="research-settings">${queue}${select}</div>`;
}

// 0.24.0 — ağaç bitince açılan seviyeli sürekli araştırmalar. Ağaç
// bitmeden yalnız bir satırlık bilgi görünür.
function renderRepeatables() {
  const data = globalThis.YeniUfuklarData;
  const items = data.researchRepeatables ?? [];
  if (!items.length || !state) return "";
  const i18n = data.i18n;
  const label = `<span class="tier-label">${escapeHtml(i18n.t("sci.repeatTier"))}</span>`;
  if (!researchTreeDone())
    return `<div class="research-tier research-repeat" data-tier="repeat">${label}<p class="research-repeat-note">${escapeHtml(i18n.t("sci.repeatLocked"))}</p></div>`;
  const levels = state.researchLevels ?? {};
  const cards = items
    .map((item) => {
      const level = Math.max(0, Math.floor(Number(levels[item.id]) || 0));
      const cost = data.research.repeatCost(item, level, state);
      const missingScience = Math.max(0, cost.science - state.science);
      const missingMoney = Math.max(0, cost.money - state.money);
      const disabled = missingScience > 0 || missingMoney > 0 || state.ended;
      const reason =
        missingScience > 0
          ? i18n.t("sci.needScience").replace("{n}", String(missingScience))
          : missingMoney > 0
            ? i18n.t("sci.needMoney").replace("{n}", formatMoney(missingMoney))
            : "";
      const nextPct =
        ((data.research.repeatFactor?.(item, level) ?? item.factor) - 1) * 100;
      const nextText = i18n.t("sci.repeatNext").replace(
        "{p}",
        formatPercent(
          nextPct.toLocaleString(
            i18n.getLang?.() === "en" ? "en-US" : "tr-TR",
            {
              maximumFractionDigits: 1,
            },
          ),
        ),
      );
      const levelText = `${i18n.t("sci.repeatLevel").replace("{n}", String(level))} · ${nextText}`;
      return `<div class="research-card research-repeat-card">
      <span class="research-icon" aria-hidden="true">${escapeHtml(item.icon)}</span>
      <span><strong>${escapeHtml(i18n.pick(item.name))} · ${escapeHtml(levelText)}</strong><small>${escapeHtml(i18n.pick(item.description))} · ${cost.science} ${escapeHtml(i18n.t("res.sciUnit"))} / ${escapeHtml(formatMoney(cost.money))}</small></span>
      <button type="button" data-repeat="${escapeHtml(item.id)}" ${disabled ? 'disabled aria-disabled="true"' : ""} title="${escapeHtml(reason)}">${escapeHtml(disabled ? reason || i18n.t("sci.research") : i18n.t("sci.research"))}</button>
    </div>`;
    })
    .join("");
  return `<div class="research-tier research-repeat" data-tier="repeat">${label}<div class="tier-cards">${cards}</div></div>`;
}

// FAZ C6 — seviye kapısı: işlem mümkün mü (dip yoksa her zaman açık).
// 0.21.0 — kapalı diplomasi düğmesi neden kapalı olduğunu ipucunda söyler.
function dipTitle(base, dip, countryId, action, minMoney) {
  if (!state || state.ended) return base;
  const i18n = globalThis.YeniUfuklarData.i18n;
  let reason = "";
  const check = dip?.canOperate?.(state, countryId, action);
  if (check && !check.ok) {
    if (check.error === "level") {
      const min = dip.OPS?.[action]?.min ?? 0;
      const level = dip.LEVELS?.[min];
      reason = i18n
        .t("dip.errLevelNeed")
        .replace("{l}", level ? i18n.t(level.key) : "");
    } else reason = dipError(check.error, check);
  }
  if (!reason && minMoney > 0 && state.money < minMoney)
    reason = i18n.t("dip.errMoneyNeed").replace("{n}", formatMoney(minMoney));
  return reason ? `${base} — ${reason}` : base;
}

// 0.88.0 — Ö19: bekleyen işlemin düğmesi kalan günü yazar ("Büyükelçi ·
// 23 gün", "Ambargo sürüyor · 60 gün"); yeni düğüm eklemez.
function dipWaitLabel(dip, countryId, action) {
  const t = globalThis.YeniUfuklarData.i18n.t;
  const days = (n) => tl(`${n} gün`, `${n} d`);
  if (action === "ambassador") {
    const left = dip?.ambassadorWait?.(state, countryId) ?? 0;
    return left > 0
      ? `${t("dip.opAmbassador")} · ${days(left)}`
      : t("dip.opAmbassador");
  }
  if (action === "sanction") {
    const left = dip?.sanctionLeft?.(state, countryId) ?? 0;
    return left > 0
      ? `${t("dip.sanctionOn")} · ${days(left)}`
      : t("dip.opSanction");
  }
  return t(dip?.OPS?.[action]?.key ?? "");
}

function dipGate(dip, countryId, action) {
  if (!dip) return true;
  const check = dip.canOperate(state, countryId, action);
  return check.ok;
}

// Sabotaj düğmesinin açıklaması: bedel, süre, başarı ve yakalanma ihtimali;
// bekleme süresi varsa onu söyler.
function raidArmed(countryId) {
  return Boolean(
    pendingRaid &&
    pendingRaid.countryId === countryId &&
    Date.now() - pendingRaid.at < 6000,
  );
}

function raidChancePct(war, countryId) {
  const chance = war.raidChance?.(state, countryId);
  return Number.isFinite(chance) ? Math.round(chance * 100) : null;
}

function raidLabel(war, relation, countryId) {
  const wait = war.cooldownRemaining(relation, state.day);
  if (wait > 0)
    return escapeHtml(
      globalThis.YeniUfuklarData.i18n.t("raid.wait").replace("{n}", wait),
    );
  if (raidArmed(countryId)) {
    const pct = raidChancePct(war, countryId);
    return escapeHtml(
      globalThis.YeniUfuklarData.i18n
        .t("raid.confirm")
        .replace("{p}", pct === null ? "?" : formatPercent(pct)),
    );
  }
  return `⚔ ${escapeHtml(globalThis.YeniUfuklarData.i18n.t("raid.button"))}`;
}

function raidTitle(war, relation, countryId) {
  if (war.attackBlockedByTreaty?.(relation))
    return globalThis.YeniUfuklarData.i18n.t("raid.treaty");
  const truce = war.raidTruce?.(state, relation) ?? 0;
  if (truce > 0)
    return globalThis.YeniUfuklarData.i18n
      .t("raid.ceasefire")
      .replace("{n}", String(truce));
  const pct = raidChancePct(war, countryId);
  return globalThis.YeniUfuklarData.i18n
    .t("raid.title")
    .replace("{c}", formatMoney(war.attackCost(state)))
    .replace("{p}", pct === null ? "?" : formatPercent(pct));
}

function sabotageTitle(esp, countryId) {
  const t = (key) => globalThis.YeniUfuklarData.i18n.t(key);
  const wait = esp.sabotageCooldown(state, countryId);
  if (wait > 0) return t("sab.errCooldown").replace("{d}", String(wait));
  const c = esp.sabotageChances(state, countryId);
  // 0.89.0 — bedel ve hasar hedefin günlük gelirine oranlı.
  const range = esp.sabotageDamageRange(state, countryId);
  return t("sab.costTitle")
    .replace("{c}", formatMoney(esp.sabotageCost(state, countryId)))
    .replace(
      "{h}",
      range.min === range.max
        ? formatMoney(range.max)
        : `${formatMoney(range.min)}–${formatMoney(range.max)}`,
    )
    .replace("{d}", String(esp.SAB_DURATION))
    .replace("{s}", String(Math.round(c.success * 100)))
    .replace("{k}", String(Math.round(c.caught * 100)));
}

// 0.35.0 — rakipler arası savaşlar ve sana karşı koalisyon.
function renderWorldConflicts() {
  const data = globalThis.YeniUfuklarData;
  const rw = data.rivalWars;
  const parts = [];
  if (state?.coalition?.members?.length) {
    const names = state.coalition.members
      .map((id) => rw?.nameOf?.(state, id) ?? id)
      .join(", ");
    const maxDays = data.diplomacy?.COALITION?.maxDays ?? 540;
    const C540 = () =>
      String(
        Math.max(
          0,
          (Number(state.coalition.since) || state.day) + maxDays - state.day,
        ),
      );
    parts.push(
      `<p class="world-conflict coalition-line">⚖ ${escapeHtml(tl(`Sana karşı koalisyon: ${names}. İlişkileri soğuyor. Bir üyeyle normalizasyon ve pakt yapar ya da ilişkiyi 60'a çıkarırsan o üye ayrılır; iki üyenin altında koalisyon dağılır. En çok ${C540()} gün daha sürer.`, `Coalition against you: ${names}. Relations are cooling. A member leaves if you normalise and sign a pact with it, or raise relations to 60; below two members the coalition breaks up. It lasts at most ${C540()} more days.`))}</p>`,
    );
  }
  for (const war of rw?.active?.(state) ?? []) {
    const a = rw.nameOf(state, war.a);
    const b = rw.nameOf(state, war.b);
    const lead =
      war.front >= 55 ? a : war.front <= 45 ? b : tl("kimse", "no one");
    const days = (Number(state.day) || 0) - war.start;
    const mediate = formatMoney(rw.mediateCost(state));
    const support = formatMoney(rw.supportCost(state));
    // 0.87.0 — Ö10: arabuluculuğun kabul şansı ve isteyen müttefikin
    // kırgınlığı kartta yazar.
    const chance = formatPercent(
      Math.round((rw.mediateChance?.(state, war) ?? 1) * 100),
    );
    const wait = rw.mediateWait?.(state, war) ?? 0;
    const asking = globalThis.YeniUfuklarData.diplomacy?.allyRequest?.(state);
    const askerName =
      asking?.warId === war.id
        ? (countryById(asking.countryId)?.shortName ?? asking.countryId)
        : null;
    const D16 = globalThis.YeniUfuklarData.diplomacy;
    const askNote = askerName
      ? ` Yardım isteyen ${askerName} kırgın kalır: ilişki −${D16.ALLY.MEDIATE_COST}, güven −${D16.TRUST.MEDIATE}.`
      : "";
    const askNoteEn = askerName
      ? ` ${askerName}, who asked for help, will be hurt: relations −${D16.ALLY.MEDIATE_COST}, trust −${D16.TRUST.MEDIATE}.`
      : "";
    const backed = war.support
      ? tl(
          `Desteklediğin: ${rw.nameOf(state, war.support)}`,
          `You back: ${rw.nameOf(state, war.support)}`,
        )
      : "";
    parts.push(`<div class="world-conflict" data-rival-war="${escapeHtml(war.id)}">
      <p>⚔ ${escapeHtml(tl(`${a} ile ${b} savaşta · ${days}. gün · önde: ${lead}`, `${a} and ${b} at war · day ${days} · ahead: ${lead}`))}${backed ? ` · ${escapeHtml(backed)}` : ""}</p>
      <div class="world-conflict-actions">
        <button type="button" data-rw-action="mediate" data-rw-war="${escapeHtml(war.id)}" ${state.ended || wait > 0 || state.money < rw.mediateCost(state) ? "disabled" : ""} title="${escapeHtml(tl(`Savaşı bitirmeyi dene: kabul ${chance}. Kabul edilirse ${mediate}, iki ülkeyle de +6 ilişki, kongrede +0,5 oy itibarı (3 yıl, en çok 1,5). Reddedilirse bedel yok, 30 gün sonra yeniden.${askNote}`, `Try to end the war: ${chance} chance of acceptance. If accepted: ${mediate}, +6 relations with both, +0.5 congress vote reputation (3 years, at most 1.5). If turned down: no cost, try again in 30 days.${askNoteEn}`))}">☮ ${escapeHtml(wait > 0 ? tl(`Arabulucu ol (${wait} gün)`, `Mediate (${wait} days)`) : tl(`Arabulucu ol · kabul ${chance}`, `Mediate · ${chance} chance`))}</button>
        <button type="button" data-rw-action="support" data-rw-war="${escapeHtml(war.id)}" data-rw-side="${escapeHtml(war.a)}" ${state.ended || war.support || state.money < rw.supportCost(state) ? "disabled" : ""} title="${escapeHtml(tl(`${trSuffix(a, "acc")} destekle: ${support}, ${a} +10, ${b} −12 ilişki`, `Back ${a}: ${support}, ${a} +10, ${b} −12 relations`))}">${escapeHtml(tl(`${trSuffix(a, "acc")} destekle`, `Back ${a}`))}</button>
        <button type="button" data-rw-action="support" data-rw-war="${escapeHtml(war.id)}" data-rw-side="${escapeHtml(war.b)}" ${state.ended || war.support || state.money < rw.supportCost(state) ? "disabled" : ""} title="${escapeHtml(tl(`${trSuffix(b, "acc")} destekle: ${support}, ${b} +10, ${a} −12 ilişki`, `Back ${b}: ${support}, ${b} +10, ${a} −12 relations`))}">${escapeHtml(tl(`${trSuffix(b, "acc")} destekle`, `Back ${b}`))}</button>
      </div>
    </div>`);
  }
  return parts.join("");
}

// 0.95.0 — madde 51: ada okunuşuna uyan Türkçe ek ("ABD'yi",
// "Hindistan'ı"); i18n yüklenmemişse eski düz biçim.
function trSuffix(word, kind = "dat") {
  const fn = globalThis.YeniUfuklarData?.i18n?.suffix;
  return fn ? fn(word, kind) : `${word}'${kind === "acc" ? "ı" : "a"}`;
}

// 0.97.0 — Ö17 özel sipariş ve Ö49 ürün sözleşmesi: Diplomasi'nin
// başında, yalnız sipariş, öneri ya da süren sözleşme varken.
function partnerTradeHtml() {
  const D = globalThis.YeniUfuklarData;
  const G = D.goods;
  if (!state || !G?.orderOf) return "";
  const dip = D.diplomacy;
  const name = (id) => countryById(id)?.shortName ?? id;
  const good = (id) => D.i18n.pick(G.goodById(id)?.name ?? { tr: id, en: id });
  const lots = (n) => formatNumber(Math.round(Number(n) || 0));
  const rc = (v) => dip?.refuseCost?.(state, v) ?? v;
  const parts = [];
  const order = G.orderOf(state);
  if (order) {
    const stock = Number(state.goods?.stock?.[order.good]) || 0;
    const left = Math.max(0, order.until - state.day);
    const ally = dip?.relationOf?.(state, order.countryId)?.alliance;
    const trust = ally
      ? tl(`, güven +${G.ORDER.TRUST_GAIN}`, `, trust +${G.ORDER.TRUST_GAIN}`)
      : "";
    const note = tl(
      `${left} gün içinde teslim et: ödeme ${formatMoney(order.pay)}, ilişki +${G.ORDER.REL_GAIN}${trust}. Stok: ${lots(stock)}. Reddetmek ilişki −${rc(G.ORDER.REFUSE)}, cevapsız bırakmak −${rc(G.ORDER.IGNORE)}.`,
      `Deliver within ${left} days: payment ${formatMoney(order.pay)}, relations +${G.ORDER.REL_GAIN}${trust}. Stock: ${lots(stock)}. Refusing costs −${rc(G.ORDER.REFUSE)} relations, no answer −${rc(G.ORDER.IGNORE)}.`,
    );
    const short = stock + 1e-9 < order.qty;
    parts.push(
      `<div class="ally-request partner-order" role="group" aria-label="${escapeHtml(tl("Özel sipariş", "Special order"))}"><strong>📦 ${escapeHtml(tl(`${name(order.countryId)} özel sipariş veriyor: ${lots(order.qty)} parti ${good(order.good)}`, `${name(order.countryId)} places a special order: ${lots(order.qty)} lots of ${good(order.good)}`))}</strong><small>${escapeHtml(note)}</small><div class="ally-request-actions"><button type="button" class="small-action" data-order-answer="deliver" ${short || state.ended ? "disabled" : ""} title="${escapeHtml(short ? tl(`Stok yetmiyor: ${lots(stock)} / ${lots(order.qty)}`, `Not enough stock: ${lots(stock)} / ${lots(order.qty)}`) : "")}">${escapeHtml(tl("Teslim et", "Deliver"))}</button><button type="button" class="ghost-button" data-order-answer="refuse">${escapeHtml(tl("Reddet", "Refuse"))}</button></div></div>`,
    );
  }
  const terms = (c) =>
    c.side === "sell"
      ? tl(
          `30 günde bir ${lots(c.qty)} parti ${good(c.good)} sat, parti başı ${formatMoney(c.price)} (bugün ${formatMoney(G.unitPrice(state, c.good))}).`,
          `Sell ${lots(c.qty)} lots of ${good(c.good)} every 30 days at ${formatMoney(c.price)} a lot (today ${formatMoney(G.unitPrice(state, c.good))}).`,
        )
      : tl(
          `30 günde bir ${lots(c.qty)} parti ${good(c.good)} al, parti başı ${formatMoney(c.price)} (bugün ${formatMoney(G.unitPrice(state, c.good))}); kıtlıkta da gelir.`,
          `Buy ${lots(c.qty)} lots of ${good(c.good)} every 30 days at ${formatMoney(c.price)} a lot (today ${formatMoney(G.unitPrice(state, c.good))}); it comes even in a shortage.`,
        );
  const offer = G.contractOfferOf(state);
  if (offer) {
    const risk = tl(
      `Eksik teslim ilişki −${rc(G.CONTRACT.SHORT_REL)}; iki eksik ya da bozmak ilişki −${rc(G.CONTRACT.BREAK_REL)}. ${Math.max(0, offer.until - state.day)} gün geçerli.`,
      `A short delivery costs −${rc(G.CONTRACT.SHORT_REL)} relations; two short ones or breaking it −${rc(G.CONTRACT.BREAK_REL)}. Valid for ${Math.max(0, offer.until - state.day)} days.`,
    );
    const busy = Boolean(G.contractOf(state));
    parts.push(
      `<div class="ally-request partner-contract" role="group" aria-label="${escapeHtml(tl("Sözleşme önerisi", "Contract offer"))}"><strong>📜 ${escapeHtml(tl(`${name(offer.countryId)} 180 günlük sözleşme öneriyor`, `${name(offer.countryId)} offers a 180-day contract`))}</strong><small>${escapeHtml(`${terms(offer)} ${risk}`)}</small><div class="ally-request-actions"><button type="button" class="small-action" data-contract-answer="accept" ${busy || state.ended ? "disabled" : ""}>${escapeHtml(tl("Kabul et", "Accept"))}</button><button type="button" class="ghost-button" data-contract-answer="decline">${escapeHtml(tl("Geç", "Pass"))}</button></div></div>`,
    );
  }
  const deal = G.contractOf(state);
  if (deal) {
    const per = G.CONTRACT.DAYS / G.CONTRACT.EVERY;
    const line = tl(
      `📜 ${name(deal.countryId)} ile sözleşme: 30 günde ${lots(deal.qty)} parti ${good(deal.good)} ${deal.side === "sell" ? "satış" : "alım"} · ${formatMoney(deal.price)}/parti · ${deal.done}/${per} teslim · sıradaki ${Math.max(0, deal.next - state.day)} gün sonra`,
      `📜 Contract with ${name(deal.countryId)}: ${deal.side === "sell" ? "sell" : "buy"} ${lots(deal.qty)} lots of ${good(deal.good)} every 30 days · ${formatMoney(deal.price)}/lot · ${deal.done}/${per} delivered · next in ${Math.max(0, deal.next - state.day)} days`,
    );
    parts.push(
      `<p class="partner-deal">${escapeHtml(line)} <button type="button" class="ghost-button" data-contract-answer="break" title="${escapeHtml(tl(`Bozmak ilişki −${rc(G.CONTRACT.BREAK_REL)}`, `Breaking it costs −${rc(G.CONTRACT.BREAK_REL)} relations`))}">${escapeHtml(tl("Boz", "Break"))}</button></p>`,
    );
  }
  return parts.join("");
}

function renderDiplomacy() {
  const t = (key) => globalThis.YeniUfuklarData.i18n.t(key);
  const esp = globalThis.YeniUfuklarData.espionage;
  const renderSpyStrip = () => {
    if (elements.spyCounterLevel) {
      elements.spyCounterLevel.textContent = t("spy.counterLevel").replace(
        "{n}",
        String(state?.counterIntel ?? 0),
      );
      elements.spyCounterBuy.disabled =
        !state || (state.counterIntel ?? 0) >= esp.COUNTER_MAX || state.ended;
    }
    if (elements.spyPending) {
      const ops = Array.isArray(state?.spyOps) ? state.spyOps : [];
      const sabOps = Array.isArray(state?.sabotage?.ops)
        ? state.sabotage.ops
        : [];
      const nameOf = (id) => countryById(id)?.shortName ?? id;
      const items = [
        ...ops.map((op) =>
          t("spy.pendingItem")
            .replace("{n}", nameOf(op.targetId))
            .replace("{d}", String(op.returnDay)),
        ),
        ...sabOps.map((op) =>
          t("sab.pendingItem")
            .replace("{n}", nameOf(op.targetId))
            .replace("{d}", String(op.dueDay)),
        ),
      ];
      elements.spyPending.textContent = items.length
        ? items.join(" · ")
        : t("spy.pendingNone");
    }
  };
  if (!state) {
    elements.diplomacyList.innerHTML = `<div class="leaderboard-empty">${tl("Diplomasi için önce ülkeni seç.", "Pick your country before diplomacy.")}</div>`;
    renderSpyStrip();
    return;
  }
  const worldLine = renderWorldConflicts();
  // 0.65.0 — müttefikin bekleyen yardım isteği listenin en üstünde.
  const allyReq = globalThis.YeniUfuklarData.diplomacy?.allyRequest?.(state);
  const allyLine = allyReq
    ? (() => {
        const rw = globalThis.YeniUfuklarData.rivalWars;
        const ally =
          countryById(allyReq.countryId)?.shortName ?? allyReq.countryId;
        const enemy = countryById(allyReq.enemy)?.shortName ?? allyReq.enemy;
        const dip = globalThis.YeniUfuklarData.diplomacy;
        const cost = rw?.supportCost?.(state) ?? 0;
        const left = Math.max(0, allyReq.until - state.day);
        // 0.87.0 — madde 47: destek verilmiş savaşta "Yardım et" kapalı;
        // karşı taraf da müttefikse "Tarafsız kal" (iki tarafla −4 ilişki).
        const war = rw?.active?.(state).find((w) => w.id === allyReq.warId);
        const both = dip.requestBothAllies?.(state, allyReq);
        // Zorluğa göre ret ve cevapsızlık bedeli (aşama 19).
        const rc = (v) => dip.refuseCost?.(state, v) ?? v;
        const refuseRel = rc(dip.ALLY.REFUSE_COST);
        const refuseTrust = rc(dip.TRUST.REFUSE);
        const ignoreRel = rc(dip.ALLY.IGNORE_COST);
        const ignoreTrust = rc(dip.TRUST.IGNORE);
        const note = both
          ? tl(
              `${left} gün içinde cevap ver. İki taraf da müttefikin: tarafsız kalmak ikisiyle −${dip.ALLY.NEUTRAL_COST} ilişki; reddetmek ilişki −${refuseRel}, güven −${refuseTrust}.`,
              `Answer within ${left} days. Both sides are your allies: staying neutral costs −${dip.ALLY.NEUTRAL_COST} relations with both; refusing costs −${refuseRel} relations and −${refuseTrust} trust.`,
            )
          : tl(
              `${left} gün içinde cevap ver. Yardım güveni +${dip.TRUST.HELP} artırır; reddetmek ilişki −${refuseRel}, güven −${refuseTrust}; cevapsız bırakmak ilişki −${ignoreRel}, güven −${ignoreTrust}.`,
              `Answer within ${left} days. Helping adds +${dip.TRUST.HELP} trust; refusing costs −${refuseRel} relations and −${refuseTrust} trust; no answer costs −${ignoreRel} relations and −${ignoreTrust} trust.`,
            );
        const helpOff = state.money < cost || Boolean(war?.support) || !war;
        const neutralBtn = both
          ? `<button type="button" class="ghost-button" data-ally-answer="neutral">${escapeHtml(tl("Tarafsız kal", "Stay neutral"))}</button>`
          : "";
        return `<div class="ally-request" role="group" aria-label="${escapeHtml(tl("Müttefik yardım isteği", "Ally request"))}"><strong>🆘 ${escapeHtml(tl(`${ally}, ${enemy} ile savaşta yardım istiyor`, `${ally} asks for help in its war with ${enemy}`))}</strong><small>${escapeHtml(note)}</small><div class="ally-request-actions"><button type="button" class="small-action" data-ally-answer="help" ${helpOff ? "disabled" : ""}>${escapeHtml(tl(`Yardım et (${formatMoney(cost)})`, `Help (${formatMoney(cost)})`))}</button>${neutralBtn}<button type="button" class="ghost-button" data-ally-answer="refuse">${escapeHtml(tl("Reddet", "Refuse"))}</button></div></div>`;
      })()
    : "";
  elements.diplomacyList.innerHTML =
    allyLine +
    partnerTradeHtml() +
    worldLine +
    state.diplomacy
      .map((relation) => {
        const country = countryById(relation.countryId);
        // FAZ C6 —6 ilişki seviyesi + bayraklar (eski4 durumun yerini alır).
        const dip = globalThis.YeniUfuklarData.diplomacy;
        const lvl = dip ? dip.levelOf(state, country.id) : null;
        const flags = [
          // 0.87.0 — Ö9: ittifakta güven sayısı (30 altı uyarı işaretli).
          relation.alliance
            ? `${t("dip.flagAlliance")} (${trustFlag(relation)})`
            : null,
          relation.pact ? t("dip.flagPact") : null,
          relation.trade ? t("dip.flagTrade") : null,
          relation.embassy ? embassyFlag(relation) : null,
          tenseFlag(relation),
        ]
          .filter(Boolean)
          .join(" · ");
        const status = lvl
          ? `<span class="dip-level lvl-${escapeHtml(lvl.id)}">${escapeHtml(
              t(lvl.key),
            )}</span>${flags ? ` <small class="dip-flags">${escapeHtml(flags)}</small>` : ""}`
          : escapeHtml(t("dip.lvlNeutral"));
        const why = relationWhy(country.id);
        const intel = state.intel?.[country.id];
        // FAZ C5 — detaylı casus raporu: doğruluk, yanlış bilgi riski,
        // güvenilirlik, tarih ve askerî derinlik (C3).
        const intelLine = intel
          ? (() => {
              const pct = (v) =>
                formatPercent(Math.round((Number(v) || 0) * 100));
              // 0.95.0 — madde 88: hazine ülkenin parasıyla, sayılar
              // dilin biçimiyle (eskiden "💰64936.71", EN "839.960").
              const intNum = (v) =>
                Number.isFinite(Number(v))
                  ? formatNumber(Math.round(Number(v)))
                  : "—";
              const relKey =
                {
                  high: "spy.relHigh",
                  medium: "spy.relMedium",
                  low: "spy.relLow",
                }[intel.reliabilityLabel] || "spy.relMedium";
              const f = intel.forces;
              const forcesLine = f
                ? `<br>⚔ ${escapeHtml(t("spy.forces"))}: ${formatNumber(Math.round(Number(f.ground) || 0))} · ${formatNumber(Math.round(Number(f.air) || 0))} · ${formatNumber(Math.round(Number(f.navy) || 0))} · 🔧${f.techLevel}`
                : "";
              return `<small class="diplomacy-intel" title="${escapeHtml(
                `${t("spy.reportTitle")} · ${t("spy.acc")} ${pct(intel.accuracy)} · ${t("spy.disinfo")} ${pct(intel.disinfo)}`,
              )}">${escapeHtml(
                t("spy.intelDay").replace("{n}", String(intel.day)),
              )}${(() => {
                // 0.84.0 — raporun yaşı ve "eskidi" etiketi (Ö50).
                const W = globalThis.YeniUfuklarData.war;
                const age = W?.spyReportAge?.(state, intel);
                if (!Number.isFinite(age)) return "";
                const stale = age >= (W.SPY_STALE_DAYS ?? 180);
                return ` · ${escapeHtml(t(stale ? "spy.stale" : "spy.age").replace("{n}", String(age)))}`;
              })()} · ✅${escapeHtml(t("spy.acc"))} ${pct(intel.accuracy)} · ⚠${escapeHtml(t("spy.disinfo"))} ${pct(intel.disinfo)} · ${escapeHtml(t(relKey))}<br>💰${escapeHtml(Number.isFinite(Number(intel.money)) ? formatMoney(Number(intel.money)) : "—")} · 🏭${intNum(intel.industry)} · ⛨${intNum(intel.power)} · 🔬${intNum(intel.labs)} · ⚙${intNum(intel.tech)}${forcesLine}</small>`;
            })()
          : "";
        // Rakip kişiliği (eski liderlik tablosundaki rozet): ülkenin nasıl
        // davrandığını kartta küçük bir simgeyle gösterir.
        const rivalAI = globalThis.YeniUfuklarData.rivalAI;
        const rival = state.rivals?.find((r) => r.id === country.id);
        const personality = rival?.personality ?? null;
        const persLabel = personality
          ? rivalAI.personalityLabels[personality]
          : "";
        const persBadge = personality
          ? ` <span class="leader-personality" title="${escapeHtml(tl("Lider tavrı", "Leader style"))}: ${escapeHtml(persLabel)}">${rivalAI.personalityIcons[personality]} ${escapeHtml(persLabel)}</span>`
          : "";
        // 0.50.0 — liderin adı, ajan ağı ve ticaret anlaşmasının koşulları.
        const D = globalThis.YeniUfuklarData;
        const leader = D.leaders?.rivalLeader?.(state, country.id);
        // 0.84.0 — rakibin ordu eğilimi (Ö45): son 30–60 günde büyüyor,
        // sabit ya da eriyor.
        const trend = D.worldMil?.trendOf?.(state, D.war?.isoFor?.(country.id));
        const trendText = trend
          ? {
              up: tl("⚔ Ordu büyüyor", "⚔ Army growing"),
              flat: tl("⚔ Ordu sabit", "⚔ Army steady"),
              down: tl("⚔ Ordu eriyor", "⚔ Army shrinking"),
            }[trend.dir]
          : "";
        const leaderLine = leader
          ? `<small class="diplomacy-leader">👤 ${escapeHtml(leader.name)}${leader.since > 1 ? ` · ${escapeHtml(leader.how === "coup" ? tl(`${leader.since}. günde darbeyle geldi`, `took power in a coup on day ${leader.since}`) : tl(`${leader.since}. günden beri`, `since day ${leader.since}`))}` : ""}${D.espionage?.networkLevel?.(state, country.id) ? ` · 🕵 ${escapeHtml(tl("Ajan ağı", "Spy network"))} ${D.espionage.networkLevel(state, country.id)}/${D.espionage.NETWORK_MAX}` : ""}${trendText ? ` · ${escapeHtml(trendText)}` : ""}</small>`
          : trendText
            ? `<small class="diplomacy-leader">${escapeHtml(trendText)}</small>`
            : "";
        const deal = relation.trade
          ? D.tradeDeals?.dealOf?.(state, country.id)
          : null;
        const dealLine = deal
          ? (() => {
              const cid = escapeHtml(country.id);
              const over = D.tradeDeals.expired(state, deal);
              const tariffName = {
                dusuk: tl("Düşük", "Low"),
                orta: tl("Orta", "Medium"),
                yuksek: tl("Yüksek", "High"),
              };
              // 0.68.0 — B11: seçili olmayan gümrüğün gerçek günlük farkı.
              const tariffs = Object.keys(D.tradeDeals.TARIFFS)
                .map((id) => {
                  const gain =
                    deal.tariff === id ? 0 : tradeGain(state, country.id, id);
                  const rel = D.tradeDeals.TARIFFS[id].relation;
                  const trustHit = D.tradeDeals.TARIFFS[id].trust;
                  const relText =
                    (rel
                      ? tl(
                          ` · ilişki ayda ${rel > 0 ? "+" : "−"}${Math.abs(rel)}`,
                          ` · relations ${rel > 0 ? "+" : "−"}${Math.abs(rel)} a month`,
                        )
                      : "") +
                    (trustHit && relation.alliance
                      ? tl(
                          ` · güven ayda −${Math.abs(trustHit)}`,
                          ` · trust −${Math.abs(trustHit)} a month`,
                        )
                      : "");
                  const gainText = gain
                    ? ` ${formatMoney(gain, { signed: true, short: true })}${tl("/gün", "/day")}`
                    : "";
                  return `<button type="button" class="deal-chip${deal.tariff === id ? " active" : ""}" data-diplomacy="${cid}" data-action="tariff" data-tariff="${id}" aria-pressed="${deal.tariff === id}" title="${escapeHtml(`${tariffName[id]}${gainText}${relText}`)}" ${state.ended ? "disabled" : ""}>${escapeHtml(tariffName[id])}${gainText ? `<small>${escapeHtml(gainText)}</small>` : ""}</button>`;
                })
                .join("");
              const terms = D.tradeDeals.renewTerms(state, country.id);
              const renew = over
                ? `<button type="button" class="deal-chip renew" data-diplomacy="${cid}" data-action="renew" ${state.ended || terms.kind === "refuse" || state.money < terms.cost ? "disabled" : ""} title="${escapeHtml(terms.kind === "refuse" ? tl("İlişki 30'un altında: ortak yenilemek istemiyor.", "Relations below 30: the partner refuses to renew.") : terms.kind === "free" ? tl("İyi ilişki: bedelsiz yenilenir.", "Good relations: renewed for free.") : tl(`Ortak ${formatMoney(terms.cost)} istiyor.`, `The partner asks ${formatMoney(terms.cost)}.`))}">${escapeHtml(tl("Yenile", "Renew"))}${terms.kind === "paid" ? ` (${escapeHtml(formatMoney(terms.cost))})` : ""}</button>`
                : "";
              const left = over
                ? tl("süresi doldu, akış yarıda", "expired, flow halved")
                : tl(
                    `${deal.until - state.day} gün kaldı`,
                    `${deal.until - state.day} days left`,
                  );
              return `<div class="trade-deal" title="${escapeHtml(tl("Düşük gümrük: gelir −%15, ilişki ayda +1. Yüksek gümrük: gelir +%25, ilişki ayda −2, müttefikte güven ayda −3. Gıda kotası: ortak her gün 2 gıda alır ve öder (stok 120'nin altına inmez).", "Low tariff: income −15%, relations +1 a month. High tariff: income +25%, relations −2 a month, an ally's trust −3 a month. Food quota: the partner buys 2 food a day and pays (stock never below 120)."))}"><small>📦 ${escapeHtml(tl("Gümrük", "Tariff"))}</small>${tariffs}<button type="button" class="deal-chip${deal.quota ? " active" : ""}" data-diplomacy="${cid}" data-action="quota" aria-pressed="${deal.quota}" ${state.ended ? "disabled" : ""}>${escapeHtml(tl("Gıda kotası", "Food quota"))}</button><small>${escapeHtml(left)}</small>${renew}</div>`;
            })()
          : "";
        return `<article class="diplomacy-card">
      <span class="diplomacy-icon" aria-hidden="true">${escapeHtml(country.flag)}</span>
      <span><strong>${escapeHtml(country.shortName)} <small class="diplomacy-score">· ${Math.round(relation.relation)}/100</small>${persBadge}</strong><small class="diplomacy-status">${status}${why ? ` <span class="dip-why">${escapeHtml(why)}</span>` : ""}</small>${leaderLine}${dealLine}${intelLine}</span>
      <div class="diplomacy-actions">
        <button type="button" data-diplomacy="${escapeHtml(country.id)}" data-action="trade" title="${escapeHtml(dipTitle(relation.trade ? t("dip.tradeTitle") : tradeTitle(country.id), dip, country.id, "trade", 0))}" ${relation.trade || state.ended || !dipGate(dip, country.id, "trade") ? "disabled" : ""}>${relation.trade ? `${tl("Ticaret", "Trade")} ✓` : `${tl("Ticaret", "Trade")}${tradeGainLabel(country.id)}`}</button>
        <button type="button" data-diplomacy="${escapeHtml(country.id)}" data-action="pact" title="${escapeHtml(dipTitle(`${t("dip.pactTitle")} · ${formatMoney(price(100))}`, dip, country.id, "pact", price(100)))}" ${relation.pact || state.money < price(100) || state.ended || !dipGate(dip, country.id, "pact") ? "disabled" : ""}>${escapeHtml(t("dip.opPact"))}${relation.pact ? " ✓" : ""}</button>
        <button type="button" data-diplomacy="${escapeHtml(country.id)}" data-action="alliance" title="${escapeHtml(dipTitle(`${t("dip.allianceTitle")} · ${formatMoney(price(180))} · ${tl("20 bilim", "20 science")}`, dip, country.id, "alliance", price(180)))}" ${relation.alliance || !relation.pact || relation.relation < 55 || state.money < price(180) || state.science < 20 || state.ended || !dipGate(dip, country.id, "alliance") ? "disabled" : ""}>${relation.alliance ? `${tl("İttifak", "Alliance")} ✓` : tl("İttifak", "Alliance")}</button>
        <button type="button" data-diplomacy="${escapeHtml(country.id)}" data-action="aid" ${state.ended || !dipGate(dip, country.id, "aid") ? "disabled" : ""} title="${escapeHtml(dipTitle(t("dip.aidBtnTitle"), dip, country.id, "aid", 0))}">🤝 ${escapeHtml(t("dip.opAid"))}</button>
        <button type="button" data-diplomacy="${escapeHtml(country.id)}" data-action="ambassador" ${state.ended || state.money < price(200) || !dipGate(dip, country.id, "ambassador") ? "disabled" : ""} title="${escapeHtml(dipTitle(t("dip.ambTitle").replace("+12", `+${dip.ambassadorGain?.(relation.relation) ?? 12}`), dip, country.id, "ambassador", price(200)))}">🏛 ${escapeHtml(dipWaitLabel(dip, country.id, "ambassador"))}</button>
        <button type="button" data-diplomacy="${escapeHtml(country.id)}" data-action="normalize" ${state.ended || state.money < price(150) || !dipGate(dip, country.id, "normalize") ? "disabled" : ""} title="${escapeHtml(dipTitle(t("dip.normTitle"), dip, country.id, "normalize", price(150)))}">☮ ${escapeHtml(t("dip.opNormalize"))}</button>
        <details class="diplomacy-more" data-dip-more="${escapeHtml(country.id)}"${dipMoreOpen.has(country.id) ? " open" : ""}><summary>${escapeHtml(t("dip.more"))}</summary><div class="diplomacy-more-body">
          <button type="button" data-diplomacy="${escapeHtml(country.id)}" data-action="envoy" ${state.ended ? "disabled" : ""} title="${escapeHtml(t("faith.envoyNote"))}">🕊 ${escapeHtml(t("faith.envoyBtn"))}</button>
          <button type="button" data-diplomacy="${escapeHtml(country.id)}" data-action="sanction" ${state.ended || state.money < price(100) || !dipGate(dip, country.id, "sanction") ? "disabled" : ""} title="${escapeHtml(dipTitle(t("dip.sanctionTitle"), dip, country.id, "sanction", price(100)))}">⛨ ${escapeHtml(dipWaitLabel(dip, country.id, "sanction"))}</button>
          <button type="button" data-diplomacy="${escapeHtml(country.id)}" data-action="spy" ${esp.canSend(state, country.id) ? "" : "disabled"} title="${escapeHtml(t("spy.costTitle"))}">🔍 ${escapeHtml(t("spy.send"))}</button>
          <button type="button" data-diplomacy="${escapeHtml(country.id)}" data-action="sabotage" ${esp.canSabotage(state, country.id) ? "" : "disabled"} title="${escapeHtml(sabotageTitle(esp, country.id))}">🧨 ${escapeHtml(t("sab.send"))}</button>
          <button type="button" class="attack-button${raidArmed(country.id) ? " is-armed" : ""}" data-diplomacy="${escapeHtml(country.id)}" data-action="attack" ${!war.canAttack(state, relation, state.day) || state.ended ? "disabled" : ""} title="${escapeHtml(raidTitle(war, relation, country.id))}">${raidLabel(war, relation, country.id)}</button>
          <button type="button" class="declare-war-button" data-diplomacy="${escapeHtml(country.id)}" data-action="declare-war" ${war.warWith(state, country.id) || state.ended ? "disabled" : ""} title="${escapeHtml(t("war.declareTitle"))}">🏳 ${escapeHtml(t("war.declare"))}</button>
        </div></details>
      </div>
      <p class="dip-info" data-dip-info="${escapeHtml(country.id)}">${escapeHtml(dipCostLine(relation))}</p>
    </article>`;
      })
      .join("");
  fillDipInfo();
  renderSpyStrip();
  renderRoutes();
}

// 0.78.0 — madde 39 / Ö36: düğmelerin bedeli ve kapalı olma nedeni
// yalnız `title`'daydı; dokunmatikte görünmüyordu. Her ülke kartında tek
// bilgi satırı var: önce ana düğmelerin bedeli, bir düğmeye dokununca
// (pasif olsa da), odaklanınca ya da üstünde durunca o düğmenin bedeli ve
// nedeni. Seçim 15 saniye sürer, yeniden çizimde korunur.
const DIP_INFO_MS = 15000;
let dipInfoPick = null;
function dipCostLine(relation) {
  const t = (key) => globalThis.YeniUfuklarData.i18n.t(key);
  const items = [];
  if (!relation.pact) items.push([t("dip.opPact"), price(100)]);
  if (!relation.alliance) items.push([tl("İttifak", "Alliance"), price(180)]);
  items.push([t("dip.opAmbassador"), price(200)]);
  items.push([t("dip.opNormalize"), price(150)]);
  return `${tl("Bedel", "Cost")}: ${items
    .map(([name, cost]) => `${name} ${formatMoney(cost, { short: true })}`)
    .join(" · ")}`;
}
function dipInfoButton(pick) {
  const sel = `.diplomacy-card [data-diplomacy="${CSS.escape(pick.countryId)}"][data-action="${CSS.escape(pick.action)}"]${pick.tariff ? `[data-tariff="${CSS.escape(pick.tariff)}"]` : ""}`;
  return elements.diplomacyList.querySelector(sel);
}
function showDipInfo(button) {
  const line = button?.closest(".diplomacy-card")?.querySelector(".dip-info");
  const text = button?.getAttribute("title");
  if (line && text && line.textContent !== text) line.textContent = text;
}
function fillDipInfo() {
  if (!dipInfoPick) return;
  if (Date.now() - dipInfoPick.at >= DIP_INFO_MS) {
    dipInfoPick = null;
    return;
  }
  showDipInfo(dipInfoButton(dipInfoPick));
}
function pickDipInfo(event) {
  const button = event.target?.closest?.(
    ".diplomacy-card button[data-diplomacy][data-action]",
  );
  if (!button) return;
  dipInfoPick = {
    countryId: button.dataset.diplomacy,
    action: button.dataset.action,
    tariff: button.dataset.tariff ?? null,
    at: Date.now(),
  };
  showDipInfo(button);
}
// Pasif düğmeye dokunmak tıklama üretmez ama `pointerdown` üretir; yakalama
// evresinde dinlenir.
for (const type of ["pointerdown", "focusin", "mouseover"])
  elements.diplomacyList?.addEventListener(type, pickDipInfo, true);

// 0.68.0 — B11: ticaret düğmesi gerçek kazancı yazar ("+₺4,2 Mr/gün").
function tradeGainLabel(countryId) {
  const gain = tradeGain(state, countryId);
  return gain > 0
    ? `<small> ${escapeHtml(formatMoney(gain, { signed: true, short: true }))}${escapeHtml(tl("/gün", "/day"))}</small>`
    : "";
}
function tradeTitle(countryId) {
  const gain = tradeGain(state, countryId);
  return tl(
    `Ticaret anlaşması: günde ${formatMoney(gain, { signed: true })} gelir, bir kerelik ${formatMoney(price(70))}, ilişki +10.`,
    `Trade deal: ${formatMoney(gain, { signed: true })} income a day, ${formatMoney(price(70))} once, relations +10.`,
  );
}

// 0.20.0: Diplomasi satırında 6 düğme görünür; baskı, istihbarat ve savaş
// "Diğer" altında. Açık bırakılan "Diğer" yeniden çizimde açık kalır.
const dipMoreOpen = new Set();
document.addEventListener("click", (event) => {
  const summary = event.target.closest?.(".diplomacy-more > summary");
  if (!summary) return;
  const id = summary.parentElement?.dataset.dipMore;
  if (!id) return;
  // Tıklama varsayılan açma/kapamadan önce gelir.
  if (summary.parentElement.open) dipMoreOpen.delete(id);
  else dipMoreOpen.add(id);
});

function addEvent(symbol, title, detail, type = "olay", options = {}) {
  // 0.44.0 — başka ülkeler arasındaki haberler "Ülkem"e girmez (yalnız
  // kronikte).
  if (options.home !== false) {
    const entry = { symbol, title, detail, day: state?.day ?? 1 };
    // 0.91.0 — Ö30: kriz haberi yeniden kurma düğmesini taşır.
    if (options.rebuild) entry.rebuild = true;
    events.unshift(entry);
    events = events.slice(0, 12); // "Ülkem" haber sekmesi: son 12 gelişme
  }
  // 0.28.0: kararı ayrıca kaydedilen gelişmeler (gelen öneri) kroniğe yazılmaz.
  if (state && options.chronicle !== false) {
    globalThis.YeniUfuklarData.chronicle.append(state, {
      type,
      title,
      detail,
    });
  }
  renderEvents();
}

let eventListHtml = "";
function renderEvents() {
  // 0.26.0: sayaç gösterilen haber sayısını yazar (eskiden "12" deyip 3
  // haber gösteriyordu); tümü Kayıtlar'daki kronikte.
  const shown = events.slice(0, 5);
  elements.eventCount.textContent = String(Math.max(shown.length, 1)).padStart(
    2,
    "0",
  );
  if (!events.length) {
    eventListHtml = "";
    elements.eventList.innerHTML = `<div class="empty-event"><span class="event-symbol">✦</span><span>${escapeHtml(
      i18nApiT("evt.emptyFirst"),
    )}</span></div>`;
    return;
  }
  const html = shown
    .map(
      (event) => `
    <div class="event-item">
      <span class="event-type" aria-hidden="true">${escapeHtml(event.symbol)}</span>
      <span><strong>${escapeHtml(event.title)}</strong><small>${escapeHtml(event.detail)}</small>${event.rebuild ? rebuildButtonHtml() : ""}</span>
      <time>${escapeHtml(i18nApiT("top.day"))} ${String(event.day).padStart(2, "0")}</time>
    </div>
  `,
    )
    .join("");
  // Aynı içerik yeniden yazılmaz (yeniden kurma düğmesi render'da güncellenir).
  if (eventListHtml !== html) {
    eventListHtml = html;
    elements.eventList.innerHTML = html;
  }
}

// 0.91.0 — Ö30: süresi geçmemiş yeniden kurma hakkı varsa haberde düğme.
function rebuildButtonHtml() {
  const crises = globalThis.YeniUfuklarData.crises;
  const items = crises?.rebuildItems?.(state) ?? {};
  const count = Object.values(items).reduce((t, n) => t + n, 0);
  if (!count || state?.ended) return "";
  const cost = Object.entries(items).reduce(
    (t, [id, n]) => t + projectCost(state, id) * n,
    0,
  );
  const i18n = globalThis.YeniUfuklarData.i18n;
  const label = i18n
    .t("crisis.rebuild")
    .replace("{n}", String(count))
    .replace("{c}", formatMoney(cost, { short: true }));
  const title = i18n
    .t("crisis.rebuildTitle")
    .replace("{d}", String(crises.rebuildDaysLeft(state)));
  return `<button type="button" class="event-rebuild" data-rebuild title="${escapeHtml(title)}">${escapeHtml(label)}</button>`;
}

function escapeHtml(value) {
  return String(value).replace(
    /[&<>"']/g,
    (character) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[character],
  );
}

function renderChronicle() {
  if (!elements.kronikList) return;
  if (activeSideTab !== "kayitlar") {
    // Gizliyken liste boşaltılır; grup açılınca yeniden çizilir.
    clearEconomyNode(elements.kronikList);
    return;
  }
  const data = globalThis.YeniUfuklarData;
  const i18n = data.i18n;
  const all = Array.isArray(state?.chronicle) ? state.chronicle : [];
  const allLabel = i18n.t("kronik.all");
  const present = data.chronicle.TYPES.filter((type) =>
    all.some((entry) => entry.type === type),
  );
  const optionSignature = present.join("|");
  if (
    elements.kronikType.dataset.signature !== optionSignature ||
    elements.kronikType.options[0]?.textContent !== allLabel
  ) {
    elements.kronikType.dataset.signature = optionSignature;
    const keep = elements.kronikType.value;
    const options = [new Option(allLabel, "all")];
    for (const type of present)
      options.push(new Option(i18n.t(`kronik.type.${type}`), type));
    elements.kronikType.replaceChildren(...options);
    elements.kronikType.value =
      keep === "all" || present.includes(keep) ? keep : "all";
  }
  const typeFilter = chronicleFilter.type;
  const rawDay = Number(chronicleFilter.day);
  const dayFilter =
    chronicleFilter.day === "" || !Number.isFinite(rawDay) ? null : rawDay;
  const matching = all.filter(
    (entry) =>
      (typeFilter === "all" || entry.type === typeFilter) &&
      (dayFilter === null || entry.day === dayFilter),
  );
  const limit = Number.isFinite(chronicleFilter.limit)
    ? Math.max(CHRONICLE_PAGE, chronicleFilter.limit)
    : CHRONICLE_PAGE;
  // Kronolojik sıra korunur; yalnız en son `limit` kayıt çizilir.
  const shown = matching.slice(Math.max(0, matching.length - limit));
  const signature = `${shown
    .map(
      (entry) =>
        `${entry.day}|${entry.type}|${entry.title}|${entry.detail}|${entry.result}`,
    )
    .join("\u241f")}\u241f${typeFilter}\u241f${dayFilter}\u241f${allLabel}`;
  if (elements.kronikList.dataset.signature !== signature) {
    elements.kronikList.dataset.signature = signature;
    elements.kronikList.replaceChildren(
      ...shown.map((entry) => {
        const item = document.createElement("li");
        item.className = "chronicle-item";
        item.dataset.type = entry.type;
        const day = document.createElement("span");
        day.className = "chronicle-day";
        day.textContent = i18n
          .t("kronik.dayLabel")
          .replace("{n}", String(entry.day));
        const type = document.createElement("span");
        type.className = `chronicle-type chronicle-type--${entry.type}`;
        type.textContent = i18n.t(`kronik.type.${entry.type}`);
        const body = document.createElement("div");
        body.className = "chronicle-body";
        const title = document.createElement("strong");
        title.textContent = entry.title;
        body.append(title);
        if (entry.detail) {
          const detail = document.createElement("p");
          detail.textContent = entry.detail;
          body.append(detail);
        }
        if (entry.result) {
          const result = document.createElement("p");
          result.className = "chronicle-result";
          result.textContent = `→ ${entry.result}`;
          body.append(result);
        }
        item.append(day, type, body);
        return item;
      }),
    );
  }
  elements.kronikCount.textContent =
    shown.length < matching.length
      ? i18n
          .t("kronik.countPart")
          .replace("{m}", String(shown.length))
          .replace("{n}", String(matching.length))
      : i18n.t("kronik.count").replace("{n}", String(matching.length));
  if (elements.kronikMore) {
    const rest = matching.length - shown.length;
    elements.kronikMore.hidden = rest <= 0;
    elements.kronikMore.textContent = i18n
      .t("kronik.more")
      .replace("{n}", String(Math.min(CHRONICLE_PAGE, rest)));
  }
  const isEmpty = shown.length === 0;
  elements.kronikEmpty.hidden = !isEmpty;
  elements.kronikList.hidden = isEmpty;
}

function renderProfile() {
  if (!elements.profileStats) return;
  const t = (key) => globalThis.YeniUfuklarData.i18n.t(key);
  const records = globalThis.YeniUfuklarData.records.load();
  const rows = [
    [t("prof.games"), String(records.games)],
    [t("prof.bestDay"), String(records.bestDay)],
    [t("prof.bestMoney"), formatMoney(records.bestMoney)],
    [t("prof.bestTech"), String(records.bestTech)],
    [
      t("prof.bestAchievements"),
      `${records.bestAchievements}/${achievements.length}`,
    ],
    [
      t("prof.current"),
      state
        ? `${state.flag ?? ""} ${state.shortName} · ${tl("GÜN", "DAY")} ${state.day}`
        : t("prof.noGame"),
    ],
    [
      t("prof.achievements"),
      `${state?.achievements?.length ?? 0}/${achievements.length}`,
    ],
  ];
  elements.profileStats.innerHTML = rows
    .map(
      ([label, value]) =>
        `<div class="profile-row"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></div>`,
    )
    .join("");
  // FAZ17 — telemetri satırı durumu
  const telemetry = globalThis.YeniUfuklarData.telemetry;
  const toggle = document.getElementById("telemetry-toggle");
  const exportButton = document.getElementById("telemetry-export");
  if (toggle && telemetry) toggle.checked = telemetry.isEnabled();
  if (exportButton && telemetry) exportButton.disabled = !telemetry.isEnabled();
}

function renderTutorial() {
  if (!elements.tutPanel) return;
  const t = (key) => globalThis.YeniUfuklarData.i18n.t(key);
  if (!state) {
    elements.tutPanel.hidden = true;
    return;
  }
  const tut = globalThis.YeniUfuklarData.tutorial;
  tut.normalizeState(state);
  if (tut.isFinished(state)) {
    elements.tutPanel.hidden = true;
    return;
  }
  const step = tut.STEPS[state.tutorialStep] ?? tut.STEPS[0];
  elements.tutPanel.hidden = false;
  elements.tutProgress.textContent = t("tut.progress")
    .replace("{n}", String(state.tutorialStep + 1))
    .replace("{m}", String(tut.STEPS.length));
  elements.tutIcon.textContent = step.icon;
  elements.tutStepTitle.textContent = t(`tut.s${state.tutorialStep}.title`);
  elements.tutStepDetail.textContent = t(`tut.s${state.tutorialStep}.detail`);
  // 0.64.0 — Mehmet'in 6. kararı: telefonda öğretici ince bir şerittir
  // ("1/5 · Yönetime başla ▸"); dokununca açılır.
  if (elements.tutStripText) {
    const stripText = `${state.tutorialStep + 1}/${tut.STEPS.length} · ${t(`tut.s${state.tutorialStep}.title`)}`;
    if (elements.tutStripText.textContent !== stripText)
      elements.tutStripText.textContent = stripText;
  }
  // 0.19.0: her adımda bir düğme: Başla / Sekmeye git / Şimdi kaydet.
  const primaryKey =
    state.tutorialStep === 0
      ? "tut.start"
      : step.trigger === "save"
        ? "tut.saveNow"
        : "tut.go";
  elements.tutPrimary.hidden = false;
  const primaryText = t(primaryKey);
  if (elements.tutPrimary.textContent !== primaryText)
    elements.tutPrimary.textContent = primaryText;
}

function renderRoutes() {
  if (!state || !elements.routesList) return;
  const data = globalThis.YeniUfuklarData;
  const i18n = data.i18n;
  data.routes.normalizeState(state);
  const signature = `${state.routes
    .map(
      (route) =>
        `${route.countryId}:${route.active}:${route.protected}:${route.warCut}`,
    )
    .join("|")}|${state.day}|${i18n.t("route.label")}`;
  if (elements.routesList.dataset.signature === signature) return;
  elements.routesList.dataset.signature = signature;
  const makeButton = (route, action, label) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "ghost-button";
    button.dataset.route = route.countryId;
    button.dataset.routeAction = action;
    button.textContent = label;
    return button;
  };
  // 0.44.0 — boşken ne işe yaradığını yazar (başlığın altı boş kalıyordu).
  if (!state.routes.length) {
    const empty = document.createElement("p");
    empty.className = "route-empty";
    empty.textContent = i18n.t("route.empty");
    elements.routesList.replaceChildren(empty);
    return;
  }
  elements.routesList.replaceChildren(
    ...state.routes.map((route) => {
      const country = countryById(route.countryId);
      const war = data.routes.atWar(state, route.countryId);
      const row = document.createElement("div");
      row.className = "route-row";
      const name = document.createElement("span");
      name.className = "route-name";
      name.textContent = `${country?.flag ?? ""} ${country?.shortName ?? route.countryId}`;
      const status = document.createElement("span");
      const statusKind = route.protected
        ? "protected"
        : route.active
          ? "active"
          : "cut";
      status.className = `route-status route-status--${statusKind}`;
      status.textContent = route.protected
        ? i18n.t("route.protected")
        : route.active
          ? i18n.t("route.active")
          : war && route.warCut
            ? i18n.t("route.warCut")
            : i18n.t("route.cut");
      const actions = document.createElement("span");
      actions.className = "route-actions";
      if (route.protected) {
        actions.append(makeButton(route, "cut", i18n.t("route.cutBtn")));
      } else if (war && !route.active) {
        actions.append(
          makeButton(route, "protect", i18n.t("route.protectBtn")),
        );
      } else if (route.active) {
        actions.append(makeButton(route, "cut", i18n.t("route.cutBtn")));
      } else {
        actions.append(makeButton(route, "open", i18n.t("route.openBtn")));
      }
      row.append(name, status, actions);
      return row;
    }),
  );
}

// 0.29.0 — ülke karşılaştırması: seçilen ölçüde altı ülke, geçmiş yıl
// sonları ve bugün. Değer en yükseğe göre çubukla da gösterilir.
function renderCompare() {
  const box = document.getElementById("compare-body");
  if (!box) return;
  if (!state || groupHidden("kayitlar")) {
    if (box.childElementCount) box.replaceChildren();
    return;
  }
  const data = globalThis.YeniUfuklarData;
  const t = data.i18n.t;
  const metric = document.getElementById("compare-metric")?.value || "gdp";
  const ids = [state.countryId, ...(state.rivals ?? []).map((r) => r.id)];
  const years = (Array.isArray(state.yearStats) ? state.yearStats : []).slice(
    -3,
  );
  const en = data.i18n.getLang?.() === "en";
  const fmt = (v) => {
    if (!Number.isFinite(v)) return "—";
    // GSYİH oyuncunun parasıyla (milyar, trilyon).
    if (metric === "gdp")
      return (
        data.currency?.formatUsd?.(state, v) ??
        `$${new Intl.NumberFormat(en ? "en-US" : "tr-TR", { notation: "compact", maximumFractionDigits: 1 }).format(v)}`
      );
    return new Intl.NumberFormat(en ? "en-US" : "tr-TR", {
      notation: metric === "army" ? "compact" : "standard",
      maximumFractionDigits: 1,
    }).format(v);
  };
  const nowVals = Object.fromEntries(
    ids.map((id) => [id, countryStats(id)[metric]]),
  );
  const max = Math.max(1, ...Object.values(nowVals).map((v) => Number(v) || 0));
  const head = `<tr><th>${escapeHtml(t("cmp.country"))}</th>${years
    .map(
      (y) =>
        `<th>${escapeHtml(t("cmp.year").replace("{y}", String(y.year)))}</th>`,
    )
    .join("")}<th>${escapeHtml(t("cmp.now"))}</th></tr>`;
  const rows = ids
    .map((id) => {
      const c = countryById(id);
      const name = `${c?.flag ?? ""} ${c?.shortName ?? id}`;
      const now = nowVals[id];
      const width = Math.round(((Number(now) || 0) / max) * 100);
      return `<tr${id === state.countryId ? ' class="is-player"' : ""}><th scope="row">${escapeHtml(name)}</th>${years
        .map((y) => `<td>${escapeHtml(fmt(y.countries?.[id]?.[metric]))}</td>`)
        .join(
          "",
        )}<td class="compare-now"><span class="compare-bar" data-w="${width}"></span><b>${escapeHtml(fmt(now))}</b></td></tr>`;
    })
    .join("");
  const note = years.length
    ? ""
    : `<p class="compare-note">${escapeHtml(t("cmp.note"))}</p>`;
  const html = `<table class="compare-table">${head}${rows}</table>${note}`;
  if (box.innerHTML === html) return;
  box.innerHTML = html;
  // Sayfa kuralı satır içi stile izin vermez; genişlik betikten verilir.
  for (const bar of box.querySelectorAll(".compare-bar"))
    bar.style.width = `${bar.dataset.w}%`;
}

// 0.30.0 — ülke görevi paneli (Devlet).
// 0.31.0 — din ve kültür adları kayıtta Türkçe; İngilizcede çevrilir.
const FAITH_EN = {
  İslam: "Islam",
  Hristiyan: "Christian",
  Yahudi: "Jewish",
  Hindu: "Hindu",
  Budizm: "Buddhism",
  Sih: "Sikh",
  Şinto: "Shinto",
  Dinssiz: "Non-religious",
  Diğer: "Other",
  Yerel: "Folk religion",
  "Yerel/İnanç": "Folk religion",
  Hoa: "Hoa",
  "Anadolu / Türk kültürü": "Anatolian / Turkish culture",
  "Kuzey Amerika kültürü": "North American culture",
  "Orta Avrupa kültürü": "Central European culture",
  "Güney Asya kültürü": "South Asian culture",
  "Doğu Asya kültürü": "East Asian culture",
  "Latin Amerika kültürü": "Latin American culture",
  "Yerel kültür": "Local culture",
};
function faithWord(word) {
  if (globalThis.YeniUfuklarData.i18n.getLang?.() !== "en") return word;
  return FAITH_EN[word] ?? word;
}
globalThis.YeniUfuklarData.faithWord = faithWord;
// 0.95.0 — görevli unvanları İngilizcede ("Haham Miriam" → "Rabbi
// Miriam"). Kayıtta ad Türkçe kalır; yalnız görüntü çevrilir.
const CLERIC_TITLE_EN = {
  İmam: "Imam",
  Hoca: "Hodja",
  Molla: "Mullah",
  Hafız: "Hafiz",
  Peder: "Father",
  Vaiz: "Preacher",
  Rahip: "Priest",
  Haham: "Rabbi",
  Keşiş: "Monk",
  Rahibe: "Nun",
  Bilge: "Sage",
  Danışman: "Counsellor",
};
function clericName(name) {
  const text = String(name ?? "");
  if (globalThis.YeniUfuklarData.i18n.getLang?.() !== "en") return text;
  const [title, ...rest] = text.split(" ");
  return CLERIC_TITLE_EN[title]
    ? [CLERIC_TITLE_EN[title], ...rest].join(" ")
    : text;
}

function renderQuest() {
  const panel = document.getElementById("quest-panel");
  if (!panel || !state || groupHidden("devlet")) return;
  const data = globalThis.YeniUfuklarData;
  const t = data.i18n.t;
  const lang = data.i18n.getLang?.() === "en" ? "en" : "tr";
  const v = data.quests?.view(state, lang);
  panel.hidden = !v;
  if (!v) return;
  const title = `${tl(`${v.chapter}. bölüm`, `Chapter ${v.chapter}`)} · ${v.name} · ${Math.min(v.current, v.total)}/${v.total}`;
  const titleEl = document.getElementById("quest-title");
  if (titleEl.textContent !== title) titleEl.textContent = title;
  document.getElementById("quest-icon").textContent = v.icon;
  const nextText = v.next
    ? v.next.era === "dijital"
      ? tl(
          "Sonraki bölüm Dijital çağda (731. gün) açılır.",
          "The next chapter opens in the Digital era (day 731).",
        )
      : v.next.era === "uzay"
        ? tl(
            "Sonraki bölüm Uzay çağında (1096. gün) açılır.",
            "The next chapter opens in the Space era (day 1096).",
          )
        : tl(
            `Yeni hedefler ${v.next.day}. günde gelir.`,
            `New targets arrive on day ${v.next.day}.`,
          )
    : "";
  const intro = v.finished ? `${t("quest.done")} ${nextText}`.trim() : v.intro;
  const introEl = document.getElementById("quest-intro");
  if (introEl.textContent !== intro) introEl.textContent = intro;
  const pct = (x) => (lang === "en" ? `${x}%` : `%${x}`);
  const html = v.steps
    .map((s) => {
      let state_ = s.done ? "✓" : s.active ? "▸" : "○";
      let prog = "";
      if (s.progress) {
        const have =
          s.type === "inflationBelow"
            ? pct(Math.round(s.progress.have * 10) / 10)
            : String(Math.floor(s.progress.have));
        const need =
          s.type === "inflationBelow"
            ? `<${pct(s.progress.need)}`
            : String(s.progress.need);
        prog = ` <span class="quest-prog">${escapeHtml(have)} / ${escapeHtml(need)}</span>`;
      }
      const hint = s.hint
        ? `<small class="quest-hint">${escapeHtml(s.hint)}</small>`
        : "";
      return `<li class="${s.done ? "is-done" : s.active ? "is-active" : ""}"><b aria-hidden="true">${state_}</b> ${escapeHtml(s.text)}${prog}<small>${escapeHtml(t("quest.reward"))}: ${escapeHtml(s.reward)}</small>${hint}</li>`;
    })
    .join("");
  const list = document.getElementById("quest-steps");
  if (list.innerHTML !== html) list.innerHTML = html;
}

// 0.30.0 — diplomasi masasında blok ve sonraki zirve.
function renderSummitLine() {
  const line = document.getElementById("summit-line");
  if (!line || !state || groupHidden("diplomasi")) return;
  const data = globalThis.YeniUfuklarData;
  const t = data.i18n.t;
  const s = data.summits;
  if (!s) return;
  const bloc = s.blocOf(state);
  const parts = [];
  if (bloc.length >= 2)
    parts.push(
      t("sum.blocLine").replace(
        "{m}",
        bloc.map((id) => countryById(id)?.shortName ?? id).join(", "),
      ),
    );
  else parts.push(t("sum.noBloc"));
  const next = Number(state.summits?.next) || s.FIRST_DAY;
  parts.push(
    t("sum.next").replace("{d}", String(Math.max(0, next - state.day))),
  );
  const text = parts.join(" · ");
  if (line.textContent !== text) line.textContent = text;
}

// 0.29.0 — süren hizip talebi: ne istendiği, ilerleme, kalan gün.
function renderFactionDemand() {
  const box = document.getElementById("faction-demand");
  if (!box || !state) return;
  const data = globalThis.YeniUfuklarData;
  const d = data.factions.demandOf?.(state);
  if (!d) {
    if (!box.hidden) box.hidden = true;
    return;
  }
  const i18n = data.i18n;
  const { fac, what } = demandText(d);
  const p = data.factions.demandProgress(state, d);
  const left = Math.max(0, d.until - state.day);
  const text = i18n
    .t("facd.box")
    .replace("{f}", fac)
    .replace("{w}", what)
    .replace("{a}", String(p.now))
    .replace("{b}", String(p.of))
    .replace("{d}", String(left));
  if (box.textContent !== text) box.textContent = text;
  box.hidden = false;
}

function renderFactions() {
  if (!state || !elements.factionsList) return;
  const data = globalThis.YeniUfuklarData;
  const i18n = data.i18n;
  data.factions.normalizeState(state);
  renderFactionDemand();
  const signature = `${data.factions.FACTIONS.map(
    (faction) => `${faction.id}:${state.factions[faction.id]}`,
  ).join("|")}|${i18n.t("fac.title")}`;
  if (elements.factionsList.dataset.signature !== signature) {
    elements.factionsList.dataset.signature = signature;
    elements.factionsList.replaceChildren(
      ...data.factions.FACTIONS.map((faction) => {
        const value = Math.round(state.factions[faction.id]);
        const row = document.createElement("div");
        row.className = "faction-row";
        row.dataset.faction = faction.id;
        const label = document.createElement("span");
        label.className = "faction-name";
        label.textContent = `${faction.icon} ${i18n.t(`fac.${faction.id}`)}`;
        const bar = document.createElement("div");
        bar.className = "faction-bar";
        bar.setAttribute("role", "img");
        bar.setAttribute(
          "aria-label",
          `${i18n.t(`fac.${faction.id}`)} ${formatPercent(value)}`,
        );
        const fill = document.createElement("i");
        fill.style.width = `${value}%`;
        if (value >= data.factions.BONUS_THRESHOLD)
          fill.className = "faction-bar--bonus";
        else if (value <= data.factions.STRIKE_THRESHOLD)
          fill.className = "faction-bar--risk";
        bar.append(fill);
        const num = document.createElement("strong");
        num.className = "faction-value";
        num.textContent = formatPercent(value);
        // Durum etiketi: bonusun açık olduğunu ya da kriz riskini söyler.
        const status = document.createElement("small");
        status.className = "faction-status";
        if (value >= data.factions.BONUS_THRESHOLD) {
          status.dataset.state = "bonus";
          status.textContent = i18n.t(`fac.bonus.${faction.id}`);
        } else if (value <= data.factions.CRISIS_THRESHOLD) {
          status.dataset.state = "crisis";
          status.textContent = i18n.t("fac.state.crisis");
        } else if (value <= data.factions.STRIKE_THRESHOLD) {
          status.dataset.state = "risk";
          status.textContent = i18n.t("fac.state.strike");
        } else {
          status.dataset.state = "calm";
          status.textContent = i18n.t(`fac.wants.${faction.id}`);
        }
        row.append(label, bar, num, status);
        return row;
      }),
    );
  }
}

// FAZ B1 — vergi paneli: oran satırları (yapısal kurulum + değer
// senkronizasyonu ayrı), gelir özeti, gösterge etkileri, politika
// geçmişi. Slider sürüklenirken yeniden kurulmaz (odak kaybı olmaz).
function ensureTaxRows() {
  const data = globalThis.YeniUfuklarData;
  const i18n = data.i18n;
  const taxes = data.taxes;
  const structure = `${taxes.TAXES.map((tax) => tax.id).join(",")}|${i18n.t("taxrate.title")}`;
  if (elements.taxList.dataset.structure === structure) return;
  elements.taxList.dataset.structure = structure;
  elements.taxList.replaceChildren(
    ...taxes.TAXES.map((tax) => {
      const row = document.createElement("div");
      row.className = "tax-row";
      row.dataset.tax = tax.id;

      const head = document.createElement("div");
      head.className = "tax-row-head";
      const label = document.createElement("span");
      label.className = "tax-name";
      label.textContent = i18n.t(`taxrate.${tax.id}`);
      const value = document.createElement("strong");
      value.className = "tax-value";
      value.dataset.role = "value";
      head.append(label, value);

      const input = document.createElement("input");
      input.type = "range";
      input.min = String(taxes.RATE_MIN);
      input.max = String(taxes.RATE_MAX);
      input.step = "1";
      input.dataset.role = "rate";
      input.setAttribute(
        "aria-label",
        `${i18n.t(`taxrate.${tax.id}`)} — ${i18n.t("taxrate.ariaRate")}`,
      );
      input.addEventListener("input", () => {
        if (!state) return;
        taxDraft = {
          ...(taxDraft ?? state.taxRates),
          [tax.id]: Number(input.value),
        };
        syncTaxPanel();
      });

      row.append(head, input);
      return row;
    }),
  );
}

function syncTaxPanel() {
  const data = globalThis.YeniUfuklarData;
  const i18n = data.i18n;
  const taxes = data.taxes;
  if (!state || !elements.taxList) {
    if (elements.taxList) {
      // Satırları temizle + yapı imzasını sıfırla (state gelince yeniden kur).
      elements.taxList.replaceChildren();
      delete elements.taxList.dataset.structure;
    }
    if (elements.taxSummary) elements.taxSummary.textContent = "";
    if (elements.taxEffects) elements.taxEffects.replaceChildren();
    if (elements.taxHistoryList) elements.taxHistoryList.replaceChildren();
    return;
  }
  taxes.normalizeState(state);
  if (!taxDraft) taxDraft = { ...state.taxRates };
  const preview = taxes.preview(state, taxDraft);

  // Satır değerleri + slider konumu
  for (const row of elements.taxList.children) {
    const id = row.dataset.tax;
    const current = state.taxRates[id];
    const next = preview.rates[id];
    const valueEl = row.querySelector('[data-role="value"]');
    const input = row.querySelector('[data-role="rate"]');
    if (valueEl) {
      valueEl.textContent =
        next === current
          ? formatPercent(current)
          : `${formatPercent(current)} → ${formatPercent(next)}`;
      valueEl.classList.toggle("tax-value--changed", next !== current);
    }
    if (input && Number(input.value) !== next) input.value = String(next);
  }

  // Gelir özeti (günlük / aylık / yıllık — mevcut → önerilen)
  if (elements.taxSummary) {
    const fmt = (n) => formatMoney(n);
    const sign = (n) => formatMoney(n, { signed: true });
    const parts = [
      `${i18n.t("taxrate.daily")}: ${fmt(preview.before.daily)} → ${fmt(preview.after.daily)} (${sign(preview.dailyDelta)})`,
      `${i18n.t("taxrate.monthly")}: ${fmt(preview.before.monthly)} → ${fmt(preview.after.monthly)}`,
      `${i18n.t("taxrate.yearly")}: ${fmt(preview.before.yearly)} → ${fmt(preview.after.yearly)}`,
    ];
    // Her satır ayrı: değer değişince satır sayısı sabit kalır, kart büyüyüp
    // küçülmez.
    const text = parts.join("\n");
    // Yalnız içerik değişince yaz (gereksiz DOM yazımını önle).
    if (elements.taxSummary.textContent !== text)
      elements.taxSummary.textContent = text;
  }

  // Gösterge etkileri
  if (elements.taxEffects) {
    const signature = `${JSON.stringify(preview.deltas)}|${i18n.t("taxrate.effectsTitle")}`;
    if (elements.taxEffects.dataset.signature !== signature) {
      elements.taxEffects.dataset.signature = signature;
      elements.taxEffects.replaceChildren(
        ...taxes.INDICATORS.map((key) => {
          const delta = preview.deltas[key];
          const cell = document.createElement("span");
          cell.className = "tax-effect";
          cell.dataset.state = delta > 0 ? "up" : delta < 0 ? "down" : "flat";
          // 0.82.0 — madde 24: enflasyon göstergesi gerçek enflasyona
          // katılır (en çok ±1 puan); ipucu bunu söyler.
          cell.title =
            key === "inflation" && taxes.inflationPressure
              ? i18n
                  .t("taxrate.inflationTitle")
                  .replace(
                    "{n}",
                    signedPoint(taxes.inflationPressure(preview.rates)),
                  )
              : i18n.t(`taxrate.ind.${key}`);
          cell.textContent = `${i18n.t(`taxrate.ind.${key}`)} ${delta > 0 ? "+" : ""}${delta}`;
          return cell;
        }),
      );
    }
  }

  // Geçmiş
  if (elements.taxHistoryList) {
    const historySignature = `${state.taxHistory.length}|${state.taxHistory[0]?.day ?? 0}|${i18n.t("taxrate.historyTitle")}`;
    if (elements.taxHistoryList.dataset.signature !== historySignature) {
      elements.taxHistoryList.dataset.signature = historySignature;
      elements.taxHistoryList.replaceChildren(
        ...state.taxHistory.slice(0, 8).map((entry) => {
          const item = document.createElement("li");
          const names = (entry.changes ?? [])
            .map(
              (change) =>
                `${i18n.t(`taxrate.${change.id}`)} ${formatPercent(change.from)}→${formatPercent(change.to)}`,
            )
            .join(", ");
          item.textContent = `${i18n.t("taxrate.historyDay")} ${entry.day}: ${names} (${entry.dailyDelta >= 0 ? "+" : ""}${entry.dailyDelta})`;
          return item;
        }),
      );
      if (!state.taxHistory.length) {
        const empty = document.createElement("li");
        empty.className = "tax-history-empty";
        empty.textContent = i18n.t("taxrate.historyEmpty");
        elements.taxHistoryList.append(empty);
      }
    }
  }

  // 0.41.0 — neden-sonuç zinciri.
  if (elements.taxChain && taxes.causeEffect) {
    const ce = taxes.causeEffect(state, taxDraft ?? state.taxRates);
    let lines = [];
    if (ce?.changed) {
      const sign = (n) => `${n > 0 ? "+" : ""}${String(n).replace(".", ",")}`;
      const moved = taxes.INDICATORS.filter((k) => ce.deltas[k]).map(
        (k) => `${i18n.t(`taxrate.ind.${k}`)} ${sign(ce.deltas[k])}`,
      );
      lines = [
        tl(
          `Oranlar → vergi geliri günde ${formatMoney(ce.dailyDelta, { signed: true })}`,
          `Rates → tax revenue ${formatMoney(ce.dailyDelta, { signed: true })} a day`,
        ),
        moved.length
          ? tl(
              `Oranlar → göstergeler: ${moved.join(", ")}`,
              `Rates → indicators: ${moved.join(", ")}`,
            )
          : null,
        moved.length
          ? tl(
              `Göstergeler → ek gelir günde ${formatMoney(ce.impactMoney, { signed: true })}, istikrar ayda ${sign(ce.impactStability)}`,
              `Indicators → extra income ${formatMoney(ce.impactMoney, { signed: true })} a day, stability ${sign(ce.impactStability)} a month`,
            )
          : null,
        // 0.82.0 — madde 24: fiyat baskısı gerçek enflasyona (±1 puan).
        taxes.inflationPressure &&
        taxes.inflationPressure(ce.rates) !==
          taxes.inflationPressure(state.taxRates)
          ? tl(
              `Göstergeler → yıllık enflasyon ${signedPoint(taxes.inflationPressure(state.taxRates))} → ${signedPoint(taxes.inflationPressure(ce.rates))} puan (vergiden en çok ±1)`,
              `Indicators → annual inflation ${signedPoint(taxes.inflationPressure(state.taxRates))} → ${signedPoint(taxes.inflationPressure(ce.rates))} points (at most ±1 from taxes)`,
            )
          : null,
        tl(
          `Meclis → destek %${ce.support}: ${ce.passes ? "geçer" : "geçmez (%50 gerekir)"}`,
          `Parliament → support ${ce.support}%: ${ce.passes ? "passes" : "fails (50% needed)"}`,
        ),
        // 0.64.0 — B20: bu oranlarla destek erirse geri dönüş kapanır.
        ce.supportDropDays
          ? tl(
              `Uyarı → bu oranlarla meclis desteği yaklaşık ${ce.supportDropDays} günde %50'nin altına iner; o zaman vergi indirimi de meclisten geçmez.`,
              `Warning → at these rates parliament support falls below 50% in about ${ce.supportDropDays} days; then a tax cut will not pass either.`,
            )
          : null,
      ].filter(Boolean);
    }
    const html = lines.map((l) => `<li>${escapeHtml(l)}</li>`).join("");
    if (elements.taxChain.dataset.html !== html) {
      elements.taxChain.dataset.html = html;
      elements.taxChain.innerHTML = html;
    }
  }

  if (elements.taxApply) elements.taxApply.disabled = !preview.changed;
}

// İşaretli, tek ondalıklı puan: "+1,0", "−0,4", "0".
function signedPoint(value) {
  const v = Math.round((Number(value) || 0) * 10) / 10;
  if (!v) return "0";
  const text = Math.abs(v).toLocaleString(tl("tr-TR", "en-US"), {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
  return `${v > 0 ? "+" : "−"}${text}`;
}

function renderTaxes() {
  if (!elements.taxList) return;
  ensureTaxRows();
  syncTaxPanel();
}

// FAZ B3 — Bakanlık paneli: yapısal kurulum (12 satır) bir kez yapılır;
// her render'da yalnız değerler/gövde senkronize edilir.
function ensureMinistryRows() {
  const data = globalThis.YeniUfuklarData;
  const i18n = data.i18n;
  const ministers = data.ministers;
  if (!elements.ministryList) return;
  const structure = `${ministers.MINISTRIES.map((m) => m.id).join(",")}|${i18n.t("ministry.title")}`;
  if (elements.ministryList.dataset.structure === structure) return;
  elements.ministryList.dataset.structure = structure;
  elements.ministryList.replaceChildren(
    ...ministers.MINISTRIES.map((ministry) => {
      const row = document.createElement("div");
      row.className = "ministry-row";
      row.dataset.ministry = ministry.id;

      const head = document.createElement("button");
      head.type = "button";
      head.className = "ministry-head";
      head.dataset.action = "toggle";
      head.setAttribute("aria-expanded", "false");

      const name = document.createElement("span");
      name.className = "ministry-name";
      name.textContent = i18n.t(`ministry.${ministry.id}`);

      const badge = document.createElement("span");
      badge.className = "minister-badge";
      badge.dataset.role = "minister";

      // 0.0.0-a26 — Y9: ok işareti CSS'te (::after), gövde yalnız bakanlık
      // açılınca kurulur; kapalı 12 bakanlık sayfaya 24 düğüm eklemez.
      head.append(name, badge);

      row.append(head);
      return row;
    }),
  );
}

/** Aday kartı: portre + kimlik + yetkinlik istatistikleri. */
function candidateCard(candidate, options = {}) {
  const data = globalThis.YeniUfuklarData;
  const i18n = data.i18n;
  const card = document.createElement("div");
  card.className = "candidate-card";
  card.dataset.candidate = candidate.id;

  const head = document.createElement("div");
  head.className = "cand-head";

  const portrait = document.createElement("span");
  portrait.className = "cand-portrait";
  portrait.style.setProperty("--hue", String(candidate.portrait.hue));
  portrait.textContent = candidate.portrait.initials;
  portrait.setAttribute("aria-hidden", "true");

  const who = document.createElement("div");
  who.className = "cand-who";
  const strong = document.createElement("strong");
  strong.textContent = `${candidate.firstName} ${candidate.lastName}`;
  const sub = document.createElement("span");
  sub.className = "cand-sub";
  sub.textContent = `${i18n.t("cand.age")} ${candidate.age} · ${i18n.t(`cand.gender.${candidate.gender}`)}`;
  who.append(strong, sub);
  head.append(portrait, who);

  if (options.ministryId) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "small-action";
    button.dataset.action = "appoint";
    button.textContent = i18n.t("ministry.appoint");
    button.setAttribute(
      "aria-label",
      `${candidate.firstName} ${candidate.lastName} — ${i18n.t("ministry.appointAria")}`,
    );
    head.append(button);
  }
  card.append(head);

  const stats = document.createElement("dl");
  stats.className = "cand-stats";
  const rows = [
    ["cand.education", i18n.t(`cand.education.${candidate.education}`)],
    ["cand.profession", candidate.profession],
    ["cand.expertise", i18n.t(`expertise.${candidate.expertise}`)],
    [
      "cand.experience",
      i18n.t("cand.years").replace("{n}", String(candidate.experience)),
    ],
    ["cand.ability", String(candidate.ability)],
    ["cand.popularity", String(candidate.popularity)],
    ["cand.loyalty", String(candidate.loyalty)],
  ];
  for (const [labelKey, value] of rows) {
    const item = document.createElement("div");
    const term = document.createElement("dt");
    term.textContent = i18n.t(labelKey);
    const detail = document.createElement("dd");
    detail.textContent = value;
    item.append(term, detail);
    stats.append(item);
  }
  card.append(stats);
  return card;
}

/** Bakanın günlük raporu (sorun tespiti / sorunsuz). */
function ministerReport(candidate) {
  const data = globalThis.YeniUfuklarData;
  const i18n = data.i18n;
  const box = document.createElement("div");
  box.className = "minister-report";
  const title = document.createElement("strong");
  title.textContent = i18n.t("report.title");
  const report = candidate.lastReport;
  const line = document.createElement("span");
  if (!report || !Number.isInteger(report.day)) {
    line.textContent = i18n.t("report.none");
    line.dataset.state = "none";
  } else {
    const score = i18n.t("report.score");
    line.textContent =
      report.kind === "problem"
        ? `${i18n.t("report.problem")} · ${score} ${report.score}`
        : `${i18n.t("report.ok")} · ${score} ${report.score}`;
    line.dataset.state = report.kind;
  }
  box.append(title, line);
  return box;
}

// 0.22.0 — öneri faydası metni; istikrar zaten doluysa bunu söyler.
function proposalBenefitText(proposal) {
  const i18n = globalThis.YeniUfuklarData.i18n;
  const ministers = globalThis.YeniUfuklarData.ministers;
  // 0.73.0 — kalıcı gelir/bilim katkısı azalan ve tavanlı: bugün
  // onaylanınca gerçekten eklenecek yüzde ve tavana kalan pay yazılır.
  const room = ministers.proposalRoom?.(state);
  const pctText = (value) => {
    const rounded = Math.round(value * 10) / 10;
    const text = new Intl.NumberFormat(
      i18n.getLang?.() === "en" ? "en-US" : "tr-TR",
      { maximumFractionDigits: 1 },
    ).format(rounded);
    return formatPercent(text);
  };
  const parts = Object.entries(proposal.benefit ?? {}).map(([key, value]) => {
    if (!key.endsWith("Pct")) return `+${value} ${i18n.t(`benefit.${key}`)}`;
    const effective = ministers.effectivePct
      ? ministers.effectivePct(state, key, value)
      : value;
    const left =
      room?.[{ incomePct: "money", sciencePct: "science" }[key]] ?? null;
    const note =
      left === null
        ? ""
        : left < 0.05
          ? ` (${i18n.t("benefit.capped")})`
          : ` (${i18n.t("benefit.room").replace("{n}", pctText(left))})`;
    return `+${pctText(effective)} ${i18n.t(`benefit.${key}`)}${note}`;
  });
  const stab = Number(proposal.benefit?.stability) || 0;
  const full = stab > 0 && (Number(state?.stability) || 0) + stab > 100;
  return parts.join(" · ") + (full ? ` ${i18n.t("benefit.full")}` : "");
}

/** Oyuncu onayı bekleyen büyük proje / önemli politika önerileri. */
function syncProposals() {
  const block = elements.proposalBlock;
  const list = elements.proposalList;
  if (!block || !list) return;
  const data = globalThis.YeniUfuklarData;
  const i18n = data.i18n;
  const ministers = data.ministers;

  if (!state) {
    block.hidden = true;
    list.replaceChildren();
    delete list.dataset.signature;
    return;
  }
  ministers.normalizeState(state);
  const pending = ministers.pendingProposals(state);
  const signature = `${pending.length}|${pending[0]?.id ?? ""}|${i18n.t("proposal.label")}`;
  // 0.21.0 — hazine yetmeyen önerinin Onayla düğmesi kapalı ve sebebini
  // söyler; liste yeniden çizilmeden her gün güncellenir.
  const syncAfford = () => {
    for (const btn of list.querySelectorAll('[data-action="approve"]')) {
      const id = btn.closest("[data-proposal]")?.dataset.proposal;
      const proposal = pending.find((entry) => entry.id === id);
      if (!proposal) continue;
      const short = (Number(state.money) || 0) < (Number(proposal.cost) || 0);
      if (btn.disabled !== short) btn.disabled = short;
      const tip = short
        ? i18n.t("proposal.errMoney").replace("{n}", formatMoney(proposal.cost))
        : "";
      if (btn.title !== tip) btn.title = tip;
      const benefit = btn
        .closest("[data-proposal]")
        ?.querySelector(".proposal-benefit");
      const text = proposalBenefitText(proposal);
      if (benefit && benefit.textContent !== text) benefit.textContent = text;
    }
  };
  if (list.dataset.signature === signature) {
    syncAfford();
    return;
  }
  list.dataset.signature = signature;

  block.hidden = pending.length === 0;
  if (!pending.length) {
    list.replaceChildren();
    return;
  }

  list.replaceChildren(
    ...pending.slice(0, 6).map((proposal) => {
      const card = document.createElement("div");
      card.className = "proposal-card";
      card.dataset.proposal = proposal.id;

      const title = document.createElement("strong");
      const ministryName = i18n.t(`ministry.${proposal.ministryId}`);
      title.textContent = i18n
        .t(`proposal.title.${proposal.kind}`)
        .replace("{n}", ministryName);

      const detail = document.createElement("p");
      detail.className = "proposal-detail";
      detail.textContent = i18n
        .t(`proposal.detail.${proposal.kind}`)
        .replace("{m}", proposal.name)
        .replace("{c}", formatMoney(proposal.cost));

      const meta = document.createElement("div");
      meta.className = "proposal-meta";
      const cost = document.createElement("span");
      cost.textContent = `${i18n.t("proposal.cost")}: ${formatMoney(proposal.cost)}`;
      meta.append(cost);
      // 0.22.0: faydalar tek satırda (bakan faydası iki kalem olabilir;
      // DOM bütçesi için ek düğüm yok).
      const benefit = document.createElement("span");
      benefit.className = "proposal-benefit";
      benefit.textContent = proposalBenefitText(proposal);
      meta.append(benefit);

      const actions = document.createElement("div");
      actions.className = "proposal-actions";
      const approve = document.createElement("button");
      approve.type = "button";
      approve.className = "small-action";
      approve.dataset.action = "approve";
      approve.textContent = i18n.t("proposal.approve");
      approve.setAttribute(
        "aria-label",
        `${i18n.t("proposal.approve")}: ${title.textContent}`,
      );
      const reject = document.createElement("button");
      reject.type = "button";
      reject.className = "ghost-button";
      reject.dataset.action = "reject";
      reject.textContent = i18n.t("proposal.reject");
      reject.setAttribute(
        "aria-label",
        `${i18n.t("proposal.reject")}: ${title.textContent}`,
      );
      actions.append(approve, reject);

      card.append(title, detail, meta, actions);
      return card;
    }),
  );
  syncAfford();
}

/** Açık bakanlığın gövdesi: mevcut bakan + aday listesi. */
function syncMinistryBody(body, ministryId) {
  const data = globalThis.YeniUfuklarData;
  const i18n = data.i18n;
  const ministers = data.ministers;
  const appointed = Object.values(state.cabinet.appointed).join(",");
  const pool = state.cabinet.pool;
  const currentId = ministers.ministerOf(state, ministryId);
  const current = currentId
    ? pool.find((entry) => entry && entry.id === currentId)
    : null;
  // state.day + rapor damgası imzada: günlük rapor aynı gün içinde de
  // (advanceDaily çağrısının ardından) tazelenir.
  const report = current?.lastReport;
  const stamp = report ? `${report.day}:${report.kind}:${report.score}` : "-";
  const signature = `${ministryId}|${state.cabinet.pool.length}|${appointed}|${state.day}|${stamp}|${i18n.t("ministry.candidates")}`;
  if (body.dataset.signature === signature) return;
  body.dataset.signature = signature;
  body.replaceChildren();

  const currentBox = document.createElement("div");
  currentBox.className = "minister-current";
  if (current) {
    currentBox.append(candidateCard(current));
    currentBox.append(ministerReport(current));
    const dismiss = document.createElement("button");
    dismiss.type = "button";
    dismiss.className = "ghost-button";
    dismiss.dataset.action = "dismiss";
    dismiss.textContent = i18n.t("ministry.dismiss");
    dismiss.setAttribute(
      "aria-label",
      `${i18n.t("ministry.dismissAria")}: ${current.firstName} ${current.lastName}`,
    );
    currentBox.append(dismiss);
  } else {
    const empty = document.createElement("p");
    empty.className = "ministry-empty";
    empty.textContent = i18n.t("ministry.empty");
    currentBox.append(empty);
  }
  body.append(currentBox);

  const title = document.createElement("h3");
  title.className = "ministry-subtitle";
  title.textContent = i18n.t("ministry.candidates");
  body.append(title);

  const list = document.createElement("div");
  list.className = "candidate-list";
  const candidates = ministers.candidatesFor(state, ministryId);
  if (!candidates.length) {
    const none = document.createElement("p");
    none.className = "ministry-empty";
    none.textContent = i18n.t("ministry.noCandidates");
    list.append(none);
  } else {
    for (const candidate of candidates)
      list.append(candidateCard(candidate, { ministryId }));
  }
  body.append(list);
}

function syncMinistryHistory() {
  const list = elements.ministryHistoryList;
  if (!list || !state) return;
  const data = globalThis.YeniUfuklarData;
  const i18n = data.i18n;
  const ministers = data.ministers;
  const history = Array.isArray(state.ministerHistory)
    ? state.ministerHistory
    : [];
  const signature = `${history.length}|${history[0]?.day ?? 0}|${history[0]?.type ?? ""}|${i18n.t("ministry.historyTitle")}`;
  if (list.dataset.signature === signature) return;
  list.dataset.signature = signature;

  if (!history.length) {
    const empty = document.createElement("li");
    empty.className = "ministry-empty";
    empty.textContent = i18n.t("ministry.historyEmpty");
    list.replaceChildren(empty);
    return;
  }
  list.replaceChildren(
    ...history.slice(0, 10).map((entry) => {
      const item = document.createElement("li");
      const ministry = ministers.ministryById(entry.ministryId);
      const ministryName = ministry
        ? i18n.t(`ministry.${ministry.id}`)
        : entry.ministryId;
      const verb =
        entry.type === "appoint"
          ? i18n.t("ministry.histAppoint")
          : i18n.t("ministry.histDismiss");
      item.textContent = `${i18n.t("ministry.historyDay")} ${entry.day}: ${ministryName} · ${entry.name} (${verb})`;
      return item;
    }),
  );
}

function syncMinistryPanel() {
  const data = globalThis.YeniUfuklarData;
  const i18n = data.i18n;
  const ministers = data.ministers;
  if (!elements.ministryList) return;

  if (!state) {
    elements.ministryList.replaceChildren();
    delete elements.ministryList.dataset.structure;
    if (elements.ministryHistoryList) {
      elements.ministryHistoryList.replaceChildren();
      delete elements.ministryHistoryList.dataset.signature;
    }
    openMinistry = null;
    syncProposals();
    return;
  }
  ministers.normalizeState(state);
  if (openMinistry && !ministers.ministryById(openMinistry))
    openMinistry = null;

  const pool = state.cabinet.pool;
  for (const row of elements.ministryList.children) {
    const ministryId = row.dataset.ministry;
    const candidateId = ministers.ministerOf(state, ministryId);
    const candidate = candidateId
      ? pool.find((entry) => entry && entry.id === candidateId)
      : null;
    const badge = row.querySelector('[data-role="minister"]');
    if (badge) {
      badge.textContent = candidate
        ? `${candidate.firstName} ${candidate.lastName}`
        : i18n.t("ministry.none");
      badge.dataset.filled = candidate ? "yes" : "no";
    }
    const open = openMinistry === ministryId;
    const head = row.querySelector(".ministry-head");
    let body = row.querySelector('[data-role="body"]');
    if (head) head.setAttribute("aria-expanded", open ? "true" : "false");
    if (open) {
      if (!body) {
        body = document.createElement("div");
        body.className = "ministry-body";
        body.dataset.role = "body";
        row.append(body);
      }
      body.hidden = false;
      syncMinistryBody(body, ministryId);
    } else body?.remove();
  }
  syncMinistryHistory();
  syncProposals();
}

// Gizli gruplardaki uzun listeler (bakanlıklar, yasalar, başarımlar,
// kronik) grup açık değilken boşaltılır; grup açılınca setSideTab yeniden
// çizer. Uzun oyunda sayfa böylece 2.100 öğe sınırının altında kalır.
function groupHidden(group) {
  return typeof activeSideTab === "string" && activeSideTab !== group;
}

function renderMinistries() {
  if (!elements.ministryList) return;
  if (groupHidden("devlet")) {
    if (elements.ministryList.firstChild)
      elements.ministryList.replaceChildren();
    delete elements.ministryList.dataset.structure;
  } else ensureMinistryRows();
  syncMinistryPanel();
}

function renderAlerts() {
  if (activeSideTab !== "kayitlar" || !elements.alertsList) return;
  const data = globalThis.YeniUfuklarData;
  const i18n = data.i18n;
  const muteLabel = i18n.t("alerts.muteLabel");
  const mutesSignature = `${data.alerts.TYPES.map(
    (type) => `${type}:${data.alerts.isMuted(type)}`,
  ).join("|")}|${muteLabel}`;
  if (elements.alertsMutes.dataset.signature !== mutesSignature) {
    elements.alertsMutes.dataset.signature = mutesSignature;
    elements.alertsMutes.replaceChildren(
      ...data.alerts.TYPES.map((type) => {
        const label = document.createElement("label");
        label.className = "alert-mute";
        const box = document.createElement("input");
        box.type = "checkbox";
        box.dataset.alertType = type;
        box.checked = data.alerts.isMuted(type);
        const text = document.createElement("span");
        text.textContent = i18n.t(`alerts.type.${type}`);
        label.append(box, text);
        return label;
      }),
    );
  }
  const entries = data.alerts.getHistory();
  const signature = `${entries
    .map((entry) => `${entry.day}|${entry.type}|${entry.param}`)
    .join("\u241f")}|${i18n.t("alerts.title")}`;
  if (elements.alertsList.dataset.signature !== signature) {
    elements.alertsList.dataset.signature = signature;
    elements.alertsList.replaceChildren(
      ...entries
        .slice()
        .reverse()
        .map((entry) => {
          const item = document.createElement("li");
          item.className = `alerts-item alerts-item--${entry.type}`;
          const day = document.createElement("span");
          day.className = "chronicle-day";
          day.textContent = i18n
            .t("kronik.dayLabel")
            .replace("{n}", String(entry.day));
          const text = document.createElement("span");
          text.textContent = i18n
            .t(`alerts.${entry.type}`)
            .replace("{n}", String(entry.param ?? ""));
          item.append(day, text);
          return item;
        }),
    );
  }
  const isEmpty = entries.length === 0;
  elements.alertsEmpty.hidden = !isEmpty;
  elements.alertsList.hidden = isEmpty;
}

function renderHistory() {
  if (!state || !Array.isArray(state.history) || !state.history.length) {
    elements.historyCount.textContent = "00";
    elements.historyList.innerHTML = `<div class="leaderboard-empty">${tl("Tarihçe için oyuna başla.", "Start a game to see history.")}</div>`;
    historySignature = null; // yeni oyun/boş durum → sıradaki çizim zorunlu
    return;
  }
  // İçerik aynıysa çizim atlanır (etkileşim başına tekrar yok).
  const lastEntry = state.history[state.history.length - 1];
  const signature = `${state.history.length}:${lastEntry?.day}:${lastEntry?.money}:${lastEntry?.score}`;
  if (signature === historySignature) return;
  // Ağır rejim: 2× (en yüksek hız) ve 200+ gün boyunca grafik çizimi2 sn'de bire kısıtlanır.
  const heavyRegime = Number(elements.speed.value) === 2 && state.day >= 200;
  const now = Date.now();
  if (heavyRegime && now - historyDrawAt < 2000) return;
  historyDrawAt = now;
  historySignature = signature;
  const historyStartedAt = performance.now();
  elements.historyCount.textContent = String(state.history.length).padStart(
    2,
    "0",
  );
  const resources = [
    { key: "money", label: tl("HAZİNE", "TREASURY"), icon: "$" },
    { key: "food", label: tl("GIDA", "FOOD"), icon: "✳" },
    { key: "science", label: tl("BİLİM", "SCIENCE"), icon: "⌬" },
  ];
  elements.historyList.innerHTML = resources
    .map((resource) => {
      const series = historySeries(state.history, resource.key);
      const latest = series.length ? series[series.length - 1] : 0;
      const rising = series.length < 2 || latest >= series[0];
      const points = sparklinePoints(series, 220, 54);
      return `<div class="history-row">
      <span class="history-label"><i aria-hidden="true">${resource.icon}</i>${resource.label}</span>
      <svg class="history-spark ${rising ? "up" : "down"}" viewBox="0 0 220 54" preserveAspectRatio="none" role="img" aria-label="${escapeHtml(tl(`${resource.label} eğilimi, ${series.length} günlük`, `${resource.label} trend, ${series.length} days`))}">
        <polyline points="${points}" vector-effect="non-scaling-stroke"></polyline>
      </svg>
      <strong class="history-value">${resource.key === "money" ? formatMoney(latest) : formatNumber(latest)}</strong>
    </div>`;
    })
    .join("");
  renderLongHistory();
  perfStats.lastHistoryMs = performance.now() - historyStartedAt;
  perfStats.historyDraws += 1;
}

// 0.51.0 — uzun dönem grafikleri (B12): 30 günde bir kayıt; hazine,
// istikrar, hizip ortalaması ve ilişki ortalaması yıllar boyunca.
let longHistorySignature = null;
function renderLongHistory() {
  const box = document.getElementById("long-history");
  const grid = document.getElementById("long-history-grid");
  const api = globalThis.YeniUfuklarData.history;
  if (!box || !grid || !api?.longSeries) return;
  const list = Array.isArray(state?.longHistory) ? state.longHistory : [];
  box.hidden = list.length < 2;
  if (list.length < 2) return;
  const last = list[list.length - 1];
  const signature = `${list.length}:${last.day}:${globalThis.YeniUfuklarData.i18n.getLang?.()}`;
  if (signature === longHistorySignature) return;
  longHistorySignature = signature;
  const firstDay = list[0].day;
  const yearOf = (day) => Math.floor((day - 1) / 365) + 1;
  const span =
    yearOf(firstDay) === yearOf(last.day)
      ? tl(`${yearOf(firstDay)}. yıl`, `Year ${yearOf(firstDay)}`)
      : tl(
          `${yearOf(firstDay)}. yıldan ${yearOf(last.day)}. yıla`,
          `Year ${yearOf(firstDay)} to year ${yearOf(last.day)}`,
        );
  const rows = [
    {
      key: "money",
      label: tl("Hazine", "Treasury"),
      fmt: (v) => formatMoney(v),
    },
    {
      key: "stability",
      label: tl("İstikrar", "Stability"),
      fmt: (v) => `${v}`,
    },
    {
      key: "factions",
      label: tl("Hizipler (ort.)", "Factions (avg)"),
      fmt: (v) => `${v}`,
    },
    {
      key: "relations",
      label: tl("İlişkiler (ort.)", "Relations (avg)"),
      fmt: (v) => `${v}`,
    },
    {
      key: "morale",
      label: tl("Ordu morali", "Army morale"),
      fmt: (v) => `${v}`,
    },
    {
      key: "reserve",
      label: tl("Yedek", "Reserve"),
      fmt: (v) => Number(v).toLocaleString(tl("tr-TR", "en-US")),
    },
    // 0.82.0 — Ö25: akış ve fiyat görünür.
    {
      key: "income",
      label: tl("Günlük gelir", "Daily income"),
      fmt: (v) => formatMoney(v),
    },
    {
      key: "inflation",
      label: tl("Enflasyon", "Inflation"),
      fmt: (v) => pctText(Number(v)),
      // Enflasyonda yükseliş kötü: çizgi rengi ters.
      invert: true,
    },
  ];
  grid.innerHTML =
    `<small class="long-history-span">${escapeHtml(span)}</small>` +
    rows
      .map((row) => {
        const series = api.longSeries(state, row.key);
        // Eski kayıtta moral ve yedek henüz yoksa satır çizilmez.
        if (series.length < 2) return "";
        const first = series[0];
        const now = series[series.length - 1];
        const rising = row.invert ? now <= first : now >= first;
        const points = sparklinePoints(series, 220, 40);
        return `<div class="history-row long-row">
      <span class="history-label">${escapeHtml(row.label)}</span>
      <svg class="history-spark ${rising ? "up" : "down"}" viewBox="0 0 220 40" preserveAspectRatio="none" role="img" aria-label="${escapeHtml(`${row.label}: ${row.fmt(first)} → ${row.fmt(now)}`)}">
        <polyline points="${points}" vector-effect="non-scaling-stroke"></polyline>
      </svg>
      <strong class="history-value" title="${escapeHtml(tl(`Başta ${row.fmt(first)}`, `At start ${row.fmt(first)}`))}">${escapeHtml(row.fmt(now))}</strong>
    </div>`;
      })
      .join("");
}

function syncAchievements() {
  if (!state) return;
  const fresh = evaluateAchievements(state, { score: scoreFor(state) });
  if (!fresh.length) return;
  state.achievements = [...(state.achievements ?? []), ...fresh];
  fresh.forEach((id) => {
    const achievement = achievementById(id);
    if (achievement)
      addEvent(
        achievement.icon,
        i18nApiT("ach.prefix").replace(
          "{title}",
          i18nApiPick(achievement.title),
        ),
        i18nApiPick(achievement.description),
      );
  });
  const latest = achievementById(fresh[fresh.length - 1]);
  if (latest) {
    showToast(
      i18nApiT("ach.newUnlocked")
        .replace("{icon}", latest.icon)
        .replace("{title}", i18nApiPick(latest.title)),
    );
    playSfx("achievement");
  }
  renderAchievements();
}

// 0.98.0 — Ö44: karnede "en büyük üç istikrar kaybı" satırı. Eski
// kayıttan gelen karnede (losses yok) satır yazılmaz.
function yearLossLine(report) {
  if (!report || !Array.isArray(report.losses)) return "";
  const i18n = globalThis.YeniUfuklarData.i18n;
  if (!report.losses.length) return i18n.t("yb.lossesNone");
  const lang = i18n.getLang?.() === "en" ? "en-US" : "tr-TR";
  const list = report.losses
    .map((e) => {
      const key = `ledger.${e.key}`;
      const label = i18n.t(key) === key ? i18n.t("ledger.other") : i18n.t(key);
      const value = Math.abs(e.value).toLocaleString(lang, {
        maximumFractionDigits: 1,
      });
      return `${label} −${value}`;
    })
    .join(" · ");
  return i18n.t("yb.losses").replace("{l}", list);
}

// Yıl sonu karnesi: Kayıtlar grubundaki "Ulusal karnesi" panelinin başında.
// Yalnız Kayıtlar grubu açıkken çizilir.
function yearbookHtml() {
  const data = globalThis.YeniUfuklarData;
  const yb = data.yearbook;
  if (!yb || !state) return "";
  if (typeof activeSideTab === "string" && activeSideTab !== "kayitlar")
    return "";
  const t = data.i18n.t;
  const en = data.i18n.getLang?.() === "en";
  const snap = yb.snapshot(state);
  const rep = snap.last ?? snap.current;
  const finished = Boolean(snap.last);
  const dec = (v, d = 1) =>
    v === null || !Number.isFinite(v)
      ? "—"
      : new Intl.NumberFormat(en ? "en-US" : "tr-TR", {
          minimumFractionDigits: d,
          maximumFractionDigits: d,
        }).format(v);
  const signed = (v, d = 1) =>
    v === null || !Number.isFinite(v)
      ? "—"
      : `${v > 0 ? "+" : v < 0 ? "−" : ""}${dec(Math.abs(v), d)}`;
  const gradeText = (g) => (g ? `${g} ${t(`yb.grade.${g}`)}` : "—");
  const row = (label, value, g) =>
    `<tr><th scope="row">${escapeHtml(label)}</th><td>${escapeHtml(value)}</td><td>${escapeHtml(gradeText(g))}</td></tr>`;
  const rows = [
    row(t("yb.growth"), formatPercent(signed(rep.growth)), rep.grades.growth),
    row(
      t("yb.inflation"),
      formatPercent(dec(rep.inflation)),
      rep.grades.inflation,
    ),
    row(
      t("yb.happiness"),
      `${dec(rep.happiness, 0)}/100`,
      rep.grades.happiness,
    ),
    row(
      t("yb.fertility"),
      `${dec(rep.fertilityEnd, 2)} (${signed(rep.fertility, 2)})`,
      rep.grades.population,
    ),
    row(
      t("yb.median"),
      `${dec(rep.medianEnd, 1)} (${signed(rep.median, 1)})`,
      null,
    ),
    row(t("yb.treasury"), formatMoney(rep.money, { signed: true }), null),
  ].join("");
  const title = finished
    ? t("yb.titleDone").replace("{y}", String(rep.year))
    : t("yb.titleNow")
        .replace("{y}", String(rep.year))
        .replace("{d}", String(rep.days));
  const extra = t("yb.extra")
    .replace("{w}", String(rep.warDays))
    .replace("{a}", String(rep.disasters))
    .replace("{m}", String(rep.mines));
  const now = finished
    ? `<small>${escapeHtml(
        t("yb.nowLine")
          .replace("{y}", String(snap.current.year))
          .replace("{d}", String(snap.current.days))
          .replace("{g}", gradeText(snap.current.overall)),
      )}</small>`
    : "";
  const losses = yearLossLine(rep);
  return `<div class="soc-card yearbook-card"><p><strong>${escapeHtml(title)} · ${escapeHtml(
    t("yb.overall"),
  )}: ${escapeHtml(gradeText(rep.overall))}</strong><small>${escapeHtml(extra)}</small>${losses ? `<small class="yearbook-losses">${escapeHtml(losses)}</small>` : ""}${now}</p><div class="table-scroll"><table class="goods-table yearbook-table"><thead><tr><th scope="col">${escapeHtml(
    t("yb.col.area"),
  )}</th><th scope="col">${escapeHtml(t("yb.col.value"))}</th><th scope="col">${escapeHtml(
    t("yb.col.grade"),
  )}</th></tr></thead><tbody>${rows}</tbody></table></div></div>`;
}

function renderAchievements() {
  const t = (key) => globalThis.YeniUfuklarData.i18n.t(key);
  const unlocked = Array.isArray(state?.achievements) ? state.achievements : [];
  elements.achievementCount.textContent = `${unlocked.length}/${achievements.length}`;
  // Liste (karne + 25 başarım, ~125 öğe) yalnız Kayıtlar grubu açıkken
  // çizilir; gizliyken boşaltılır ve sayfa 2.100 öğe sınırının altında
  // kalır. Grup açılınca setSideTab yeniden çizer (madenler gibi).
  if (groupHidden("kayitlar")) {
    clearEconomyNode(elements.achievementList);
    return;
  }
  // 0.28.0: kilitli başarımlar bir düğmenin arkasında; açılınca çizilir.
  // Kayıtlar 2. yılda 32 başarımla 2.100 öğe sınırını aşıyordu.
  const chip = (achievement) => {
    const owned = unlocked.includes(achievement.id);
    const masked = Boolean(achievement.hidden) && !owned;
    const title = masked
      ? t("ach.hiddenTitle")
      : i18nApiPick(achievement.title);
    const description = masked
      ? t("ach.hiddenDesc")
      : i18nApiPick(achievement.description);
    if (owned)
      return `<div class="achievement-chip unlocked is-compact" title="${escapeHtml(description)}"><span class="achievement-icon" aria-hidden="true">${achievement.icon}</span><strong>${escapeHtml(title)}</strong></div>`;
    return `<div class="achievement-chip${masked ? " hidden-achievement" : ""}" title="${escapeHtml(description)}"><span class="achievement-icon" aria-hidden="true">🔒</span><strong>${escapeHtml(title)}</strong><small>${escapeHtml(description)}</small></div>`;
  };
  const owned = achievements.filter((a) => unlocked.includes(a.id));
  const locked = achievements.filter((a) => !unlocked.includes(a.id));
  const lockedHtml = !locked.length
    ? ""
    : achievementsShowLocked
      ? locked.map(chip).join("") +
        `<button type="button" class="ghost-button achievement-toggle" data-ach-locked="hide">${escapeHtml(t("ach.hideLocked"))}</button>`
      : `<button type="button" class="ghost-button achievement-toggle" data-ach-locked="show">${escapeHtml(t("ach.showLocked").replace("{n}", String(locked.length)))}</button>`;
  elements.achievementList.innerHTML =
    yearbookHtml() + owned.map(chip).join("") + lockedHtml;
}

// Danışman kartı (kabine toplantısı): seçeneklerin etkisini kısa yazıyla.
// 0.85.0 — Ö51: karar verilmeyen kartın istikrar bedeli ("1", "0,5").
function councilPenaltyText(value) {
  const en = globalThis.YeniUfuklarData.i18n.getLang?.() === "en";
  return new Intl.NumberFormat(en ? "en-US" : "tr-TR", {
    maximumFractionDigits: 1,
  }).format(Number(value) || 0);
}

function councilEffectsText(effects) {
  const t = globalThis.YeniUfuklarData.i18n.t;
  const en = globalThis.YeniUfuklarData.i18n.getLang?.() === "en";
  const signed = (v) =>
    `${v > 0 ? "+" : "−"}${new Intl.NumberFormat(en ? "en-US" : "tr-TR", { maximumFractionDigits: 2 }).format(Math.abs(v))}`;
  const fill = (key, values) =>
    Object.entries(values).reduce(
      (out, [k, v]) => out.replaceAll(`{${k}}`, String(v)),
      t(key),
    );
  const parts = [];
  // 0.85.0 — Ö51: tutarın yanında kaç günlük gelir olduğu da yazar.
  const days = (v) =>
    typeof incomeDaysText === "function" ? incomeDaysText(Math.abs(v)) : "";
  if (effects.money)
    parts.push(
      fill("council.fx.money", {
        v: `${effects.money > 0 ? "+" : "−"}${formatMoney(Math.abs(effects.money))}${days(effects.money)}`,
      }),
    );
  for (const key of ["stability", "food", "science", "industry"])
    if (effects[key])
      parts.push(fill(`council.fx.${key}`, { v: signed(effects[key]) }));
  if (effects.inflation)
    parts.push(
      fill("council.fx.inflation", {
        v: signed(effects.inflation.add),
        d: effects.inflation.days,
      }),
    );
  if (effects.foodDaily)
    parts.push(
      fill("council.fx.foodDaily", {
        v: signed(effects.foodDaily.add),
        d: effects.foodDaily.days,
      }),
    );
  if (effects.loan)
    parts.push(
      fill("council.fx.loan", {
        a: `${formatMoney(effects.loan.amount)}${days(effects.loan.amount)}`,
        t: formatMoney(effects.loan.amount * effects.loan.rate),
        d: effects.loan.days,
      }),
    );
  if (effects.unemployment)
    parts.push(
      fill("council.fx.unemployment", { v: signed(effects.unemployment) }),
    );
  if (effects.life)
    parts.push(fill("council.fx.life", { v: signed(effects.life) }));
  if (effects.recruit)
    parts.push(
      fill("council.fx.recruit", { v: Math.round(effects.recruit * 100) }),
    );
  if (effects.enemyRelation)
    parts.push(
      fill("council.fx.enemyRelation", { v: signed(effects.enemyRelation) }),
    );
  if (effects.relationAll)
    parts.push(
      fill("council.fx.relationAll", { v: signed(effects.relationAll) }),
    );
  if (effects.worstRelation)
    parts.push(
      fill("council.fx.worstRelation", { v: signed(effects.worstRelation) }),
    );
  return parts.join(", ");
}

function councilByText(option) {
  const t = globalThis.YeniUfuklarData.i18n.t;
  const ministry = t(`ministry.${option.ministry}`);
  return option.name
    ? t("council.byMinister")
        .replace("{n}", option.name)
        .replace("{m}", ministry)
    : t("council.byMinistry").replace("{m}", ministry);
}

function renderCouncilCard() {
  const council = globalThis.YeniUfuklarData.council;
  if (!council || !state) return false;
  if (typeof activeSideTab === "string" && activeSideTab !== "devlet")
    return false;
  const snap = council.snapshot(state);
  if (!snap?.card) return false;
  const t = globalThis.YeniUfuklarData.i18n.t;
  const card = snap.card;
  const sig = [
    card.issue,
    card.left,
    globalThis.YeniUfuklarData.i18n.getLang?.(),
    card.options.map((o) => (state.money < o.cost ? 0 : 1)).join(""),
    card.options.map((o) => o.name ?? "").join(","),
  ].join("|");
  if (elements.advisorTip.dataset.councilSig === sig) return true;
  elements.advisorTip.dataset.councilSig = sig;
  const options = card.options
    .map(
      (o) =>
        `<div class="soc-card"><p><strong>${escapeHtml(t(`council.opt.${o.id}`))}</strong><small>${escapeHtml(councilByText(o))}</small><small>${escapeHtml(councilEffectsText(o.effects))}</small></p><button type="button" class="small-action" data-council="${escapeHtml(o.id)}"${
          state.money < o.cost || state.ended ? " disabled" : ""
        }>${escapeHtml(t("council.choose"))}</button></div>`,
    )
    .join("");
  elements.advisorTip.innerHTML = `<div class="advisor-card"><span class="advisor-icon" aria-hidden="true">${escapeHtml(card.icon)}</span><span class="advisor-copy"><strong>${escapeHtml(
    `${t("council.label")} · ${t(`council.issue.${card.issue}`)}`,
  )}</strong><small>${escapeHtml(
    `${t(`council.issue.${card.issue}Detail`).replace("{m}", formatMoney(card.line ?? 300))} ${t(
      card.lapsePenalty > 0 ? "council.leftPenalty" : "council.left",
    )
      .replace("{d}", String(card.left))
      .replace("{p}", councilPenaltyText(card.lapsePenalty))}`,
  )}</small></span></div>${options}`;
  return true;
}

function renderAdvisor() {
  if (renderCouncilCard()) return;
  delete elements.advisorTip.dataset.councilSig;
  const tip = state ? getAdvisorTip(state, { score: scoreFor(state) }) : null;
  if (!tip) {
    elements.advisorTip.innerHTML = `<div class="leaderboard-empty">${tl("Danışman önerileri için oyuna başla.", "Start a game to get advisor tips.")}</div>`;
    return;
  }
  elements.advisorTip.innerHTML = `<div class="advisor-card">
    <span class="advisor-icon" aria-hidden="true">${tip.icon}</span>
    <span class="advisor-copy"><strong>${escapeHtml(i18nApiPick(tip.title))}</strong><small>${escapeHtml(i18nApiPick(tip.detail))}</small></span>
  </div>`;
}

// Üst çubuktaki kaynak: değer + küçük günlük değişim. Hazine ülkenin kendi
// parasıyla yazılır. Gıda stok tamponunda duruyorsa (fazlası satılıyor
// ya da depo dolu) bunu söyleyen kısa bir not çıkar; kart "takıldı" görünmez.
// v0.7 — değer artınca/azalınca kaynak kartında kısa bir işaret.
const lastResourceValues = {};
function flashResource(id, value) {
  const feedback = globalThis.YeniUfuklarData.uiFeedback;
  const previous = lastResourceValues[id];
  lastResourceValues[id] = value;
  if (!feedback || previous === undefined) return;
  const direction = feedback.changeDirection(previous, value);
  const card = elements[id]?.closest(".top-resource");
  if (!direction || !card) return;
  card.classList.remove("bump-up", "bump-down");
  void card.offsetWidth; // animasyonu baştan başlat
  card.classList.add(direction === "up" ? "bump-up" : "bump-down");
}

// v0.7 — sol menüde bekleyen iş sayıları (Devlet: kararlar, Kayıtlar: yeni
// uyarılar). Sayı data-count özniteliğinde; sekme adı (metin) değişmez.
let alertsSeenCount = 0;
function renderTabBadges() {
  const data = globalThis.YeniUfuklarData;
  const feedback = data.uiFeedback;
  if (!feedback) return;
  const alertTotal = data.alerts?.getHistory?.().length ?? 0;
  if (activeSideTab === "kayitlar" || alertTotal < alertsSeenCount)
    alertsSeenCount = alertTotal;
  const counts = feedback.tabCounts(state, alertTotal, alertsSeenCount);
  for (const [group, count] of Object.entries(counts)) {
    const tab = document.getElementById(`tab-${group}`);
    if (!tab) continue;
    const text = feedback.badgeText(count);
    const before = tab.dataset.count || "";
    const label = tab.querySelector(".side-tab-label")?.textContent || "";
    const name = text
      ? `${label} (${data.i18n.t("tabs.pending").replace("{n}", text)})`
      : null;
    if (name && tab.getAttribute("aria-label") !== name)
      tab.setAttribute("aria-label", name);
    if (!name && tab.hasAttribute("aria-label"))
      tab.removeAttribute("aria-label");
    if (before === text) continue;
    if (text) tab.dataset.count = text;
    else delete tab.dataset.count;
    if (text) {
      tab.classList.remove("badge-pop");
      void tab.offsetWidth;
      tab.classList.add("badge-pop");
    }
  }
}

function syncMegaDetail() {
  const select = document.getElementById("mega-select");
  const out = document.getElementById("mega-detail");
  if (!select || !out) return;
  const text = select.selectedOptions?.[0]?.dataset.detail ?? "";
  if (out.textContent !== text) out.textContent = text;
  out.hidden = !text;
}

function setResource(id, value, rate) {
  flashResource(id, value);
  const isMoney = id === "money";
  // 0.33.0 — 10.000'i geçen bilim/gıda sayıları kısaltılır ("42,6 bin");
  // yoksa kutu "4…." diye kesiliyordu.
  const compact = (n) => {
    if (Math.abs(n) < 10000) return formatNumber(n);
    const en = globalThis.YeniUfuklarData.i18n.getLang?.() === "en";
    // 0.44.0 — kısaltmalar elle yazılır: bazı tarayıcılar Türkçe için de
    // "253,5 B" (billion) gösteriyordu.
    const units = en
      ? [
          [1e12, "T"],
          [1e9, "B"],
          [1e6, "M"],
          [1e3, "K"],
        ]
      : [
          [1e12, "trilyon"],
          [1e9, "milyar"],
          [1e6, "milyon"],
          [1e3, "bin"],
        ];
    const [size, unit] = units.find(([u]) => Math.abs(n) >= u);
    const head = new Intl.NumberFormat(en ? "en-US" : "tr-TR", {
      maximumFractionDigits: 1,
    }).format(n / size);
    return en ? `${head}${unit}` : `${head} ${unit}`;
  };
  // 0.48.0 — telefonda (≤700 px) hazine kısa birimle yazılır ("₺25,6 mr");
  // dört kaynak tek satıra sığar. Tam tutar title'da.
  const phone = typeof window !== "undefined" && window.innerWidth <= 700;
  const fmt = (n, signed, full = false) =>
    isMoney
      ? formatMoney(n, { signed, short: phone && !full })
      : `${signed && n > 0 ? "+" : ""}${compact(n)}`;
  const valueElement = elements[id];
  valueElement.textContent = fmt(value, false);
  if (isMoney) valueElement.title = phone ? fmt(value, false, true) : "";
  // Uzun tutar ("₺63,9 trilyon") kutudan taşmasın: yazı biraz küçülür.
  valueElement.classList.toggle(
    "is-long",
    valueElement.textContent.length > 12,
  );
  const trend = elements[`${id}Trend`];
  trend.textContent = `${rate >= 0 ? "↗" : "↘"} ${fmt(rate, true)}`;
  trend.classList.toggle("positive", rate >= 0);
  trend.classList.toggle("negative", rate < 0);
  const note = elements[`${id}Note`];
  if (!note) return;
  let text = "";
  const trade = globalThis.YeniUfuklarData.resourceTrade;
  if (id === "food" && trade) {
    const share = trade.exportShare(state, id);
    if (value >= trade.RESOURCE_CAP) text = i18nApiT("res.noteFull");
    else if (value >= trade.STOCK_RESERVE && share > 0)
      text = globalThis.YeniUfuklarData.i18n.fixSuffixes(
        i18nApiT("res.noteSelling").replace("{p}", String(share)),
      );
  }
  // 0.34.0 — bilim kartı stoğun neye dönüştüğünü yazar: bilim kendiliğinden
  // teknolojiye çevrilir; kart seviyeyi ve sıradaki seviyeye ne kaldığını
  // gösterir.
  if (id === "science" && state && typeof techLevelCost === "function") {
    const reserve = globalThis.YeniUfuklarData.config.SCIENCE_RESERVE ?? 0;
    const cost = techLevelCost(state.tech);
    const pct = Math.max(
      0,
      Math.min(99, Math.floor(((value - reserve) / cost) * 100)),
    );
    // 0.44.0 — dar masaüstünde (≤1280 px) kısa yazılır; 1024 px'de
    // "Teknoloji…" diye kesiliyordu. Tam metin title'da.
    const narrow =
      typeof window !== "undefined" &&
      window.innerWidth > 760 &&
      window.innerWidth <= 1280;
    const techText = narrow
      ? tl(
          `Tek. ${formatNumber(state.tech)} · %${pct}`,
          `Tech ${formatNumber(state.tech)} · ${pct}%`,
        )
      : tl(
          `Teknoloji ${formatNumber(state.tech)} · %${pct}`,
          `Tech ${formatNumber(state.tech)} · ${pct}%`,
        );
    note.hidden = false;
    if (note.textContent !== techText) note.textContent = techText;
    note.classList.add("is-info");
    note.title = tl(
      `Bilim ${formatNumber(reserve)} yedeğin üstüne çıkınca kendiliğinden teknolojiye dönüşür. Sıradaki seviye ${formatNumber(cost)} bilim.`,
      `Science above the ${formatNumber(reserve)} reserve turns into technology by itself. The next level costs ${formatNumber(cost)} science.`,
    );
    return;
  }
  note.hidden = !text;
  if (note.textContent !== text) note.textContent = text;
  note.title = text
    ? tl(
        "Depo dolunca fazlanın bu kadarı satılır",
        "When storage is full, this share of the surplus is sold",
      )
    : "";
  valueElement
    .closest(".top-resource")
    ?.classList.toggle("is-capped", Boolean(text));
}

function renderMap(country) {
  const worldMap = globalThis.YeniUfuklarData?.worldMap;
  if (worldMap) {
    worldMap.refreshHighlights();
    const iso = worldMap.playerIsoFor(country.id);
    if (iso) worldMap.showCountryIfIdle(iso);
    worldMap.refreshSelected?.();
  } else {
    document.querySelectorAll(".map-marker").forEach((marker) => {
      marker.classList.toggle("home", marker.dataset.country === country.id);
      marker.classList.remove("selected");
    });
    elements.mapCardFlag.textContent = country.flag;
    elements.mapCardName.textContent = country.name;
    elements.mapCardDetail.textContent = `${country.capital} · ${tl("Başkent", "Capital")}`;
    elements.mapCard.hidden = false;
  }
  elements.mapDate.textContent = `${tl("GÜN", "DAY")} ${String(state.day).padStart(2, "0")}`;
  elements.countryPill.hidden = false;
  elements.countryFlag.textContent = country.flag;
  elements.countryName.textContent = country.shortName;
  elements.countryCapital.textContent = country.capital;
}

// 0.19.0 — ulusal hedefler ve mega projeler paneli (Devlet).
let lastAmbitionsKey = "";
function renderAmbitions() {
  const data = globalThis.YeniUfuklarData;
  const amb = data.ambitions;
  const list = document.getElementById("ambitions-goals");
  const select = document.getElementById("mega-select");
  const button = document.getElementById("mega-start");
  const status = document.getElementById("mega-status");
  if (!amb || !state || !list || !select) return;
  const a = amb.ensure(state);
  const t = data.i18n.t;
  const rw = amb.rewardFor(state);
  const reward = t("amb.reward")
    .replace("{m}", formatMoney(rw.money))
    .replace("{s}", String(rw.science));
  const goalsHtml = a.goals
    .map(
      (g) =>
        `<li class="${g.done ? "is-done" : ""}">${g.done ? "✓" : "○"} ${escapeHtml(goalLabel(g))} <small>${escapeHtml(
          g.done
            ? t("amb.doneShort")
            : `${amb.goalProgress(state, g)} · ${reward}`,
        )}</small></li>`,
    )
    .join("");
  const eyebrow = document.getElementById("ambitions-eyebrow");
  const eyebrowText = t("amb.eyebrowYear").replace("{y}", String(a.year || 1));
  if (eyebrow && eyebrow.textContent !== eyebrowText)
    eyebrow.textContent = eyebrowText;
  if (list.innerHTML !== goalsHtml) list.innerHTML = goalsHtml;
  // Mega proje seçimi: yalnız liste ya da bedel değişince yeniden çizilir.
  // 0.20.0: bedel hazineyle ölçeklenir, aynı anda 2 proje yürür.
  const active = a.megas.map((x) => x.id);
  const costs = amb.MEGA.map((m) => formatMoney(amb.costFor(state, m)));
  const stages = amb.MEGA.map((m) => amb.stageOf(state, m.id));
  const key = `${stages.join(",")}|${active.join(",")}|${data.i18n.getLang?.() ?? ""}|${state.countryId}|${costs.join(",")}`;
  if (key !== lastAmbitionsKey) {
    lastAmbitionsKey = key;
    const previous = select.value;
    const blocked = (id) => !amb.megaOpen(state, id) || active.includes(id);
    select.innerHTML = amb.MEGA.map((m, i) => {
      const locked = amb.megaLocked?.(state, m.id);
      const done = !locked && !amb.megaOpen(state, m.id);
      const running = active.includes(m.id);
      const eraName = locked
        ? data.i18n.pick(
            data.config.ERAS?.find((e) => e.id === m.era)?.name ?? {
              tr: "",
              en: "",
            },
          )
        : "";
      const tag = locked
        ? ` (${t("amb.eraLocked").replace("{e}", eraName)})`
        : done
          ? ` (${t("amb.doneShort")})`
          : running
            ? ` (${t("amb.running")})`
            : stages[i] > 0
              ? ` (${t("amb.stage").replace("{n}", String(stages[i] + 1))})`
              : "";
      // 0.33.0 — seçenek kısa kalır; süre ve etki alttaki satırda yazar.
      const label = `${m.icon} ${data.i18n.pick(m.name)} — ${costs[i]}${tag}`;
      // 0.75.0 — Ö23: gelir veren projede "kendini ~N günde öder".
      const gain = m.income ? megaReturn(state, m) : 0;
      const payback = gain > 0 ? Math.round(amb.costFor(state, m) / gain) : 0;
      const detail = `${m.days} ${t("amb.days")} · ${data.i18n.pick(m.effect)}${payback ? ` · ${t("amb.payback").replace("{n}", String(payback))}` : ""}`;
      return `<option value="${m.id}" data-detail="${escapeHtml(detail)}"${blocked(m.id) ? " disabled" : ""}>${escapeHtml(label)}</option>`;
    }).join("");
    const firstOpen = amb.MEGA.find((m) => !blocked(m.id));
    select.value =
      previous && !blocked(previous)
        ? previous
        : (firstOpen?.id ?? amb.MEGA[0].id);
  }
  syncMegaDetail();
  const full = a.megas.length >= amb.MEGA_SLOTS;
  const allDone = amb.MEGA.every((m) => !amb.megaOpen(state, m.id));
  const noneLeft = !amb.anyMegaLeft(state);
  select.disabled = full || noneLeft;
  button.disabled = full || noneLeft;
  const warned =
    megaWarning && megaWarning.id === select.value && !button.disabled;
  if (!warned && button.dataset.confirm) delete button.dataset.confirm;
  const buttonText = t(warned ? "amb.megaStartAnyway" : "amb.megaStart");
  if (button.textContent !== buttonText) button.textContent = buttonText;
  button.classList.toggle("is-warn", Boolean(warned));
  const warnEl = document.getElementById("mega-warn");
  if (warnEl) {
    const warnText = warned ? megaWarning.text : "";
    if (warnEl.textContent !== warnText) warnEl.textContent = warnText;
    warnEl.hidden = !warned;
  }
  const lines = amb.megaStatuses(state).map((m) =>
    t(m.stalled ? "amb.megaStalled" : "amb.megaProgress")
      .replace("{i}", m.icon)
      .replace("{n}", data.i18n.pick(m.name))
      .replace("{p}", String(m.percent))
      .replace("{d}", `${m.daysDone}/${m.days}`)
      .replace("{c}", formatMoney(m.daily)),
  );
  const text = lines.length
    ? lines.join(" ")
    : allDone
      ? t("amb.megaAllDone")
      : `${t("amb.megaHint")} ${t("amb.megaCostNote")}`;
  if (status.textContent !== text) status.textContent = text;
}

// 0.19.0 — Devlet sekmesinin ipucu: sayı renderTabBadges'te (data-count);
// burada üzerine gelince neyin beklediği yazılır.
function renderAttention() {
  const data = globalThis.YeniUfuklarData;
  const tab = document.getElementById("tab-devlet");
  if (!tab || !state) return;
  const t = data.i18n.t;
  const decisions =
    (state.council?.card ? 1 : 0) +
    (data.ministers?.pendingProposals?.(state)?.length ?? 0) +
    (state.society?.proposal ? 1 : 0) +
    (state.pendingDecisions?.length ?? 0);
  const empty = data.ambitions?.emptyMinistries?.(state) ?? 0;
  const parts = [];
  if (decisions > 0)
    parts.push(t("amb.att.decisions").replace("{n}", String(decisions)));
  if (empty > 0) parts.push(t("amb.att.empty").replace("{n}", String(empty)));
  if (tab.dataset.baseTitle === undefined)
    tab.dataset.baseTitle = tab.getAttribute("title") ?? "";
  const base = tab.dataset.baseTitle;
  const title = parts.length
    ? [base, ...parts].filter(Boolean).join(" · ")
    : base;
  if (tab.getAttribute("title") !== title) tab.setAttribute("title", title);
}

function render() {
  const renderStartedAt = performance.now();
  // 0.38.0 — oyun bittiyse üstte "Sonucu aç / Yeni oyun" şeridi.
  if (typeof syncEndedBanner === "function") syncEndedBanner();
  if (!state) {
    renderRegions();
    renderResearch();
    renderDiplomacy();
    renderHistory();
    renderAchievements();
    renderAdvisor();
    renderFactions();
    renderTaxes();
    renderMinistries();
    renderMilitary();
    renderWar();
    renderFaith();
    renderUnrest();
    renderDisaster();
    renderAiGoals();
    renderNews();
    renderRoutes();
    renderLaws();
    renderPolitics();
    renderGoal();
    renderIdentity();
    renderDecisions();
    renderTutorial();
    renderChronicle();
    renderAlerts();
    return;
  }
  // Önce: statik metinlerdeki sabit tutarlar (ör. "Yatırım (¤200)") ülke parasıyla
  // ve günün fiyat seviyesiyle yeniden yazılır (ülke ya da gün değişince). Dinamik metinler
  // bundan sonra çizildiği için üzerine yazılmaz.
  const moneyKey = `${state.countryId}|${state.day}`;
  if (moneyKey !== lastMoneyTextKey) {
    lastMoneyTextKey = moneyKey;
    globalThis.YeniUfuklarData.i18n.apply();
  }
  const country = countryById(state.countryId);
  const rates = ratesFor(state);
  elements.day.textContent = String(state.day).padStart(2, "0");
  elements.mapDate.textContent = `${tl("GÜN", "DAY")} ${String(state.day).padStart(2, "0")}`;
  renderSeasons();
  renderMines();
  renderArmy();
  renderSociety();
  renderAmbitions();
  renderAttention();
  elements.pauseIcon.textContent = state.paused ? "▶" : "Ⅱ";
  // Duraklat/Devam et düğmesi: etiket + aria duruma göre değişsin.
  const pauseBtn = elements.pauseButton;
  const wantAttr = state.paused
    ? "aria-label:action.resumeAria;title:action.resumeTitle"
    : "aria-label:action.pauseAria;title:action.pauseTitle";
  if (pauseBtn.dataset.i18nAttr !== wantAttr) {
    pauseBtn.dataset.i18nAttr = wantAttr;
    const dict = globalThis.YeniUfuklarData.i18n;
    pauseBtn.setAttribute(
      "aria-label",
      dict.t(state.paused ? "action.resumeAria" : "action.pauseAria"),
    );
    pauseBtn.setAttribute(
      "title",
      dict.t(state.paused ? "action.resumeTitle" : "action.pauseTitle"),
    );
  }
  elements.status.classList.toggle("live", !state.paused && !state.ended);
  const statusText = state.ended
    ? i18nApiT("status.ended")
    : state.paused
      ? i18nApiT("status.paused")
      : i18nApiT("status.live");
  elements.status.innerHTML = `<i></i> ${escapeHtml(statusText)}`;
  elements.profileFlag.textContent = country.flag;
  elements.profileCountry.textContent = country.shortName;
  elements.profileCapital.textContent = country.capital;
  // Nüfus yıllık artış hızıyla değişir (society.populationNow).
  const popNow = globalThis.YeniUfuklarData.society?.populationNow?.(state);
  const popText = Number.isFinite(popNow)
    ? globalThis.YeniUfuklarData.society.formatPopulation(
        popNow,
        globalThis.YeniUfuklarData.i18n.getLang?.() === "en" ? "en" : "tr",
      )
    : country.population;
  if (elements.population.textContent !== popText)
    elements.population.textContent = popText;
  // 0.78.0 — madde 38: istikrar tam sayı yazılır ("%81.39999999999988"
  // görünüyordu); çubuk gerçek değeri gösterir.
  elements.stability.textContent = formatPercent(Math.round(state.stability));
  elements.stabilityMeter.style.width = `${state.stability}%`;
  renderStabilityLedger();
  elements.tech.textContent = tl(
    `Seviye ${state.tech} · ${state.labs} araştırma merkezi`,
    `Level ${state.tech} · ${state.labs} research centers`,
  );
  elements.taxPolicy.value = fiscalPolicies[state.taxPolicy]
    ? state.taxPolicy
    : "balanced";
  // 0.64.0 — değişiklikten sonra 30 gün bekleme: seçici kapanır, kaç gün
  // kaldığı açıklamada yazar.
  const policyWait =
    typeof policyDaysLeft === "function" ? policyDaysLeft() : 0;
  elements.taxPolicy.disabled = state.ended || policyWait > 0;
  elements.policyDescription.textContent =
    fiscalPolicies[elements.taxPolicy.value].description +
    (policyWait > 0
      ? ` ${globalThis.YeniUfuklarData.i18n.t("policy.wait").replace("{n}", String(policyWait))}`
      : "");
  // Madde-B — ihracat payı seçicileri kayıttaki değeri gösterir.
  const exportTrade = globalThis.YeniUfuklarData.resourceTrade;
  if (exportTrade && elements.exportFood) {
    elements.exportFood.value = String(exportTrade.exportShare(state, "food"));
    elements.exportFood.disabled = Boolean(state.ended);
  }
  // 0.21.0 — mega proje taksitleri de her gün hazineden çıkar; üst çubuk
  // bunları göstermeyince hazine yerinde sayarken büyük artış yazıyordu.
  const megaDaily =
    Number(globalThis.YeniUfuklarData.ambitions?.megaDailyTotal?.(state)) || 0;
  // 0.22.0 — vergi dışında her gün işleyen kalemler (ordu, ithalat, dış
  // ticaret, enflasyon…) de sayılır; üst çubuk gerçek değişime yaklaşır.
  const otherDaily =
    Number(globalThis.YeniUfuklarData.centralBank?.recurringDaily?.(state)) ||
    0;
  lastMoneyRate = rates.money - megaDaily + otherDaily;
  setResource("money", state.money, lastMoneyRate);
  if (elements.moneyTrend)
    elements.moneyTrend.title =
      globalThis.YeniUfuklarData.i18n.t("bank.trendTitle");
  setResource("food", state.food, rates.food);
  setResource("science", state.science, rates.science);
  renderMap(country);
  // FAZ C2 — petrol fiyatı göstergesi (dunya ekonomisi simülasyonu)
  const oil = globalThis.YeniUfuklarData.worldEcon?.oilPrice(state);
  const oilEl = document.getElementById("oil-price");
  if (oilEl)
    oilEl.textContent = Number.isFinite(oil)
      ? `$${oil.toLocaleString(globalThis.YeniUfuklarData.i18n?.getLang?.() === "en" ? "en-US" : "tr-TR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}`
      : "—";
  renderRegions();
  renderResearch();
  renderDiplomacy();
  renderHistory();
  renderAchievements();
  renderAdvisor();
  renderFactions();
  renderTaxes();
  renderMinistries();
  renderMilitary();
  renderWar();
  renderFaith();
  renderUnrest();
  renderDanger();
  renderDecisionBadge();
  renderDisaster();
  renderAiGoals();
  renderNews();
  renderRoutes();
  renderInflationCard();
  renderCentralBank();
  renderGoods();
  renderMarkets();
  renderLaws();
  renderPolitics();
  renderGoal();
  renderIdentity();
  renderDecisions();
  renderTutorial();
  renderChronicle();
  renderAlerts();
  renderCompare();
  renderQuest();
  renderSummitLine();
  renderTabBadges();
  // Ö30: kriz haberindeki yeniden kurma düğmesi süre dolunca kalkar.
  if (events.some((event) => event.rebuild)) renderEvents();
  elements.saveButton.disabled = false;
  elements.loadButton.disabled = !hasSavedGame();
  // 0.29.0: çağ yatırımları çağa gelince görünür; başlıkta çağın adı.
  const eraNow = globalThis.YeniUfuklarData.config.eraOf?.(state.day);
  const eraEl = document.querySelector(".projects-panel .decision-count");
  if (eraEl && eraNow) {
    const text = globalThis.YeniUfuklarData.i18n.pick(eraNow.name);
    if (eraEl.textContent !== text) eraEl.textContent = text;
  }
  ensureEraProjectCards();
  document.querySelectorAll(".project-card").forEach((button) => {
    const project = projects[button.dataset.project];
    button.hidden = Boolean(
      project?.era &&
      !globalThis.YeniUfuklarData.config.eraReached?.(state.day, project.era),
    );
    // Fiyat ülkenin kendi parasıyla (piyasa kuruyla) gösterilir.
    const costEl = button.querySelector(".project-cost");
    if (costEl) {
      const text = formatMoney(projectCost(state, button.dataset.project));
      if (costEl.textContent !== text) costEl.textContent = text;
    }
    // 0.62.0 — sanayi kartı kendini kaç günde ödediğini söyler (B13).
    // 0.83.0 — Ö15: liman kartı da geri dönüşü yazar; ticaret anlaşması
    // yoksa gelir vermediğini söyler.
    // 0.94.0 — Akıllı fabrika (sanayi +2) da, kartı görünürken.
    const paying = button.dataset.project;
    const industryGain = projects[paying]?.industry ?? 0;
    const paysBack =
      paying === "industry" ||
      paying === "port" ||
      (industryGain > 0 && !button.hidden);
    if (paysBack && costEl) {
      let pay = button.querySelector(".project-payback");
      if (!pay) {
        pay = document.createElement("small");
        pay.className = "project-payback";
        costEl.after(pay);
      }
      const ret =
        paying === "port"
          ? portReturn(state)
          : industryReturn(state) * (industryGain || 1);
      const days = ret > 0 ? Math.round(projectCost(state, paying) / ret) : 0;
      const i18n = globalThis.YeniUfuklarData.i18n;
      // Liman çoğaldıkça katkı azalır; 10 yılı aşan geri dönüş yazılmaz.
      // 0.0.0-a26 — Y10: liman kartı ortak sayısını da yazar ("3 ortakla
      // ~345 günde öder").
      const partners =
        paying === "port"
          ? (state.diplomacy ?? []).filter((d) => d?.trade).length
          : 0;
      const text =
        days && (paying !== "port" || days <= PORT_PAYBACK_SHOW_MAX)
          ? paying === "port"
            ? i18n
                .t("proj.portPayback")
                .replace("{p}", String(partners))
                .replace("{n}", String(days))
            : i18n.t("proj.payback").replace("{n}", String(days))
          : paying !== "port"
            ? ""
            : routeIncome(state, state.diplomacy ?? []) > 0
              ? i18n.t("proj.portSaturated")
              : i18n.t("proj.portNoTrade");
      if (pay.textContent !== text) pay.textContent = text;
    }
    // 0.91.0 — Yazılım vadisinin beklemesi (V7) ve krizden sonra yarı
    // fiyatlı yeniden kurma (Ö30) kartta tek satır; yoksa satır kalkar.
    const id = button.dataset.project;
    const rules = globalThis.YeniUfuklarData.projectRules;
    const wait = rules?.waitLeft?.(state, id) ?? 0;
    // Veri merkezi ve Uydu üssü kurulur ama teknoloji payı beklemede.
    const techWait =
      (id === "datacenter" || id === "satellite") && rules
        ? rules.techWaitLeft(state)
        : 0;
    const rebuildCount =
      globalThis.YeniUfuklarData.crises?.rebuildItems?.(state)?.[id] ?? 0;
    const i18nCard = globalThis.YeniUfuklarData.i18n;
    const noteText =
      wait > 0
        ? i18nCard.t("proj.wait").replace("{n}", String(wait))
        : techWait > 0
          ? i18nCard.t("proj.techWait").replace("{n}", String(techWait))
          : rebuildCount > 0
            ? i18nCard
                .t("proj.rebuildNote")
                .replace("{n}", String(rebuildCount))
                .replace(
                  "{d}",
                  String(
                    globalThis.YeniUfuklarData.crises.rebuildDaysLeft(state),
                  ),
                )
            : "";
    let noteEl = button.querySelector(".project-note");
    if (noteText && !noteEl && costEl) {
      noteEl = document.createElement("small");
      noteEl.className = "project-note";
      (button.querySelector(".project-payback") ?? costEl).after(noteEl);
    }
    if (noteEl && !noteText) noteEl.remove();
    else if (noteEl && noteEl.textContent !== noteText)
      noteEl.textContent = noteText;
    button.disabled =
      state.ended || wait > 0 || state.money < projectCost(state, id);
  });
  perfStats.renders += 1;
  perfStats.lastRenderMs = performance.now() - renderStartedAt;
}

// 0.83.0 — liman kartında yazılan en uzun geri dönüş (gün).
const PORT_PAYBACK_SHOW_MAX = 3650;

// 0.94.0 — Ö27: Akıllı fabrika kartı çağ gelince kurulur. Veri merkezi
// ve Uydu üssü gibi gizli durmaz: kilitli kart sayfada 7 düğüm tutuyordu
// (final.js DOM bütçesi 2150).
const LAZY_PROJECT_CARDS = [{ id: "smartfactory", after: "satellite" }];
function ensureEraProjectCards() {
  const data = globalThis.YeniUfuklarData;
  for (const { id, after } of LAZY_PROJECT_CARDS) {
    const project = projects[id];
    if (!project || !data.config.eraReached?.(state.day, project.era)) continue;
    if (document.querySelector(`.project-card[data-project="${id}"]`)) continue;
    const anchor = document.querySelector(
      `.project-card[data-project="${after}"]`,
    );
    if (!anchor) continue;
    const t = data.i18n.t;
    const button = document.createElement("button");
    button.className = "project-card";
    button.type = "button";
    button.dataset.project = id;
    button.innerHTML = `<span class="project-icon industry-icon">${escapeHtml(project.symbol)}</span><span class="project-copy"><strong data-i18n="proj.${id}.name">${escapeHtml(t(`proj.${id}.name`))}</strong><small data-i18n="proj.${id}.sub">${escapeHtml(t(`proj.${id}.sub`))}</small><span class="project-cost"></span></span><span class="project-arrow" aria-hidden="true">＋</span>`;
    button.addEventListener("click", () => invest(id));
    anchor.after(button);
  }
}

// FAZ C3 — askerlik paneli: kuvvet dağılımı, envanter, hazırlık, moral,
// günlük gider ve asker alımı maliyeti.
function renderMilitary() {
  const api = globalThis.YeniUfuklarData.worldMil;
  if (!api || !state) return;
  const mil = api.ensure(state);
  if (!mil) return;
  const upkeep = api.playerUpkeep(mil);
  const total = api.totalForces(mil);
  const put = (id, value) => {
    const el = document.getElementById(id);
    if (el) el.textContent = value;
  };
  const int = (v) =>
    Number.isFinite(v)
      ? new Intl.NumberFormat(numberLocale(), {
          maximumFractionDigits: 0,
        }).format(Math.round(v))
      : "—";
  put(
    "mil-power-badge",
    String(Math.max(0, Math.round(Number(state.power) || 0))),
  );
  put("mil-active", int(total));
  put("mil-ground", int(mil.ground));
  put("mil-air", int(mil.air));
  put("mil-navy", int(mil.navy));
  put("mil-reserve", int(mil.reserve));
  put(
    "mil-equip",
    tl(
      `${int(mil.tanks)} tank · ${int(mil.aircraft)} uçak · ${int(mil.ships)} gemi`,
      `${int(mil.tanks)} tanks · ${int(mil.aircraft)} aircraft · ${int(mil.ships)} ships`,
    ),
  );
  put("mil-readiness", formatPercent(Math.round(mil.readiness)));
  put("mil-morale", formatPercent(Math.round(mil.morale)));
  put("mil-upkeep", `${formatMoney(upkeep.total)} / ${tl("gün", "day")}`);
  // 0.24.0 — gerçek veri: asker başına aylık maaş. 0.25.0: ülkenin parasıyla.
  const payUsd = Number(mil.monthlyPay);
  const fx = globalThis.YeniUfuklarData.currency?.formatUsd;
  put(
    "mil-pay",
    `${typeof fx === "function" ? fx(state, payUsd) : `$${int(payUsd)}`} / ${tl("asker", "soldier")}`,
  );
  // 0.28.0: gerçek maaş ile oyundaki günlük gider karışıyordu (ABD'de
  // aylık $6 bin × 396 bin asker ≈ günde $79 milyon, gider $5,5 milyon).
  // Oyundaki gider dengeli tutulur; bunu satırın açıklaması söyler.
  const payEl = document.getElementById("mil-pay");
  if (payEl) payEl.title = globalThis.YeniUfuklarData.i18n.t("mil.payNote");
  const upkeepEl = document.getElementById("mil-upkeep");
  if (upkeepEl)
    upkeepEl.title = globalThis.YeniUfuklarData.i18n.t("mil.upkeepNote");
  // 0.84.0 — yıpranma satırı ve ikmal anahtarı (Ö6).
  const plan = api.supplyPlan?.(state);
  const supplyText = document.getElementById("mil-supply-text");
  const supplyBtn = document.getElementById("mil-supply-toggle");
  if (plan && supplyText) {
    const dict = globalThis.YeniUfuklarData.i18n;
    const key = {
      on: "mil.supplyOn",
      short: "mil.supplyShort",
      full: "mil.supplyFull",
      "low-money": "mil.supplyLow",
      off: "mil.supplyOff",
    }[plan.status];
    const attr = Math.round((api.yearlyAttrition?.() ?? 0.136) * 100);
    // 0.0.0-a26 — madde 51: sayı ekleri okunuşa göre ("%89'u", "%130'a").
    supplyText.textContent = dict.fixSuffixes(
      dict
        .t(key)
        .replace("{a}", String(attr))
        .replace("{n}", int(plan.n))
        .replace("{w}", int(plan.wear))
        .replace(
          "{c}",
          formatMoney(
            plan.status === "low-money" ? plan.budget * 20 : plan.cost,
          ),
        )
        .replace("{t}", String(Math.round(plan.target * 100)))
        .replace("{s}", String(Math.round(plan.share))),
    );
  }
  if (plan && supplyBtn) {
    const keyBtn = plan.on ? "mil.supplyBtnOn" : "mil.supplyBtnOff";
    supplyBtn.dataset.i18n = keyBtn;
    supplyBtn.textContent = globalThis.YeniUfuklarData.i18n.t(keyBtn);
    supplyBtn.setAttribute("aria-pressed", plan.on ? "true" : "false");
  }
  const branch = document.getElementById("mil-branch")?.value ?? "ground";
  const count = Math.max(
    100,
    Math.min(
      100000,
      Number(document.getElementById("mil-count")?.value) || 1000,
    ),
  );
  // 0.74.0 — bedel fiyat ölçeğiyle büyür (worldMil.recruitCost); kolun
  // tavanı ve hazinenin yettiği asker "en çok N asker" satırında.
  const cost = api.recruitCost
    ? api.recruitCost(state, branch, count)
    : Math.ceil(count * (api.RECRUIT_COST[branch] ?? 0.5));
  put("mil-cost", formatMoney(cost));
  const limit = api.recruitLimit?.(state, branch);
  const capEl = document.getElementById("mil-cap");
  if (capEl && limit) {
    const dict = globalThis.YeniUfuklarData.i18n;
    const en = dict.getLang?.() === "en";
    const num = (v) =>
      new Intl.NumberFormat(en ? "en-US" : "tr-TR", {
        maximumFractionDigits: 0,
      }).format(Math.max(0, Math.round(Number(v) || 0)));
    const name = dict.t(`mil.${branch}`);
    const lower = en ? name.toLowerCase() : name.toLocaleLowerCase("tr-TR");
    // 0.96.0 — tavan katsayısı genç nüfusa bağlı (Ö48), sabit %130 değil.
    const k = String(Math.round((Number(limit.share) || 1.3) * 100));
    capEl.textContent =
      limit.room > 0
        ? dict
            .t("mil.capLine")
            .replace("{n}", num(limit.max))
            .replace("{branch}", lower)
            .replace("{cap}", num(limit.cap))
            .replace("{k}", k)
        : dict
            .t("mil.capFull")
            .replace("{branch}", name)
            .replace("{cap}", num(limit.cap))
            .replace("{k}", k);
  }
}

// ---- FAZ C4 — savaş cephesi paneli ---------------------------------------
// 0.84.0 — savunma satırı (Ö2): sefer kuvveti, savunma şansı ve kalan
// seferberlik + tahkimatla şans. Bilgi yoksa eski not.
function defenseLine(w) {
  const D = globalThis.YeniUfuklarData;
  const t = D.i18n.t;
  const o = D.war?.defenseOutlook?.(state, w.id);
  if (!o) return t("war.defenseNote");
  const n = Number(o.expedition || 0).toLocaleString(
    D.i18n.getLang?.() === "en" ? "en-US" : "tr-TR",
  );
  // 0.0.0-a26 — madde 51: "ordusunun %60'ı" (ek okunuşa göre).
  return D.i18n.fixSuffixes(
    t(o.canPrep ? "war.defenseLine" : "war.defenseLineDone")
      .replace("{n}", n)
      .replace("{e}", String(Math.round(o.expeditionShare)))
      .replace("{c}", String(Math.round(o.chance * 100)))
      .replace("{p}", String(Math.round(o.prepChance * 100))),
  );
}

// 0.86.0 — cephe kartının saati (madde 11): cephe uçtaysa geride kalanın
// kaç gün içinde teslim olacağı, değilse en geç 180. gündeki barış. Eskiden
// "165 gün sonra barış kendiliğinden imzalanır" yazıyordu, ama savaşlar
// teslimiyetle çok daha önce bitiyordu.
function warClockText(w, days) {
  const D = globalThis.YeniUfuklarData;
  const t = D.i18n.t;
  const cfg = D.war?.WAR_CFG;
  if (cfg && Number.isFinite(w.edgeSince)) {
    const left = Math.max(
      0,
      cfg.EDGE_DAYS - ((w.lastDay ?? w.startDay) - w.edgeSince),
    );
    const loserIso = w.front < 50 ? w.attacker.iso : w.defender.iso;
    const me = loserIso === D.war.isoFor(state.countryId);
    const loser = loserIso === w.attacker.iso ? w.attacker : w.defender;
    return t(me ? "war.edgeInMe" : "war.edgeIn")
      .replace("{n}", String(left))
      .replace("{c}", warSideLabel(loser));
  }
  return t("war.peaceIn").replace("{n}", String(Math.max(0, 180 - days)));
}

// 0.86.0 — Ö3: rakibin barış teklifi (ya da kazanan rakibin şartı) cephe
// kartında; kabul, pazarlık ve ret oyuncunun.
function warOfferHtml(w) {
  const o = w.offer;
  if (!o) return "";
  const D = globalThis.YeniUfuklarData;
  const t = D.i18n.t;
  // Kabul bugünkü işgali devreder; kart da bugünkü bölgeleri yazar.
  // 0.97.0 — Ö8: kazanan oyuncunun hedefi bölge sayısını sınırlar.
  const taken = w.occupied.slice(0, D.war.landCap?.(state, w, o.winner));
  const lands = taken.length
    ? taken.map((x) => D.war.territoryName(state, x)).join(", ")
    : "—";
  const text = t(o.playerWinning ? "war.offerLine" : "war.demandLine")
    .replace("{m}", formatMoney(o.reparations))
    .replace("{t}", lands);
  const id = escapeHtml(w.id);
  const btn = (kind, label) =>
    `<button type="button" class="ghost-button" data-war-action="offer-${kind}" data-war-id="${id}">${escapeHtml(t(label))}</button>`;
  return `<div class="war-offer"><p class="war-note">🕊 ${escapeHtml(text)}</p><div class="war-actions">${btn("accept", "war.offerAccept")}${o.haggled ? "" : btn("haggle", o.playerWinning ? "war.offerHaggleUp" : "war.offerHaggleDown")}${btn("reject", "war.offerReject")}</div></div>`;
}

// 0.97.0 — Ö4: haftalık duruş (dört düğme) ve Ö8: savaşın hedefi tek
// satırda. Yalnız savaş sürerken çizilir.
function warStanceHtml(w) {
  const D = globalThis.YeniUfuklarData;
  const warApi = D.war;
  if (!warApi?.STANCE_IDS) return "";
  const t = D.i18n.t;
  const id = escapeHtml(w.id);
  const now = warApi.STANCES[w.stance] ? w.stance : "balanced";
  const wait = warApi.stanceWait(state, w.id);
  const goal = warApi.WAR_GOALS?.[w.goal]
    ? `${t("war.goalLine").replace("{g}", t(`war.goalShort.${w.goal}`))} · `
    : "";
  const note = `${goal}${t(`war.stanceNote.${now}`)}${wait > 0 ? ` ${t("war.stanceWait").replace("{n}", String(wait))}` : ""}`;
  const buttons = warApi.STANCE_IDS.map(
    (s) =>
      `<button type="button" class="ghost-button" data-war-action="stance-${s}" data-war-id="${id}" aria-pressed="${s === now ? "true" : "false"}" ${s !== now && wait > 0 ? "disabled" : ""}>${escapeHtml(t(`war.stance.${s}`))}</button>`,
  ).join("");
  return `<p class="war-note war-stance-note">${escapeHtml(note)}</p><div class="war-actions war-stance" role="group" aria-label="${escapeHtml(t("war.stance"))}">${buttons}</div>`;
}

function renderWar() {
  const list = document.getElementById("war-list");
  const panel = document.getElementById("war-panel");
  if (!list || !panel) return;
  const warApi = globalThis.YeniUfuklarData.war;
  if (!state || !warApi) {
    list.innerHTML = "";
    panel.hidden = true;
    return;
  }
  const wars = warApi.activeWars(state);
  const recovery = warApi.recoveryRemaining(state);

  // 0.27.0: süren ültimatom savaş panelinin başında geri sayımla görünür.
  const ult = globalThis.YeniUfuklarData.army?.ultimatumOf?.(state);
  const ultHtml = ult
    ? `<p class="war-ultimatum">⚠ ${escapeHtml(
        globalThis.YeniUfuklarData.i18n
          .t("army.ultimatumNow")
          .replace(
            "{c}",
            warApi.sideName(state, ult.rid, warApi.isoFor(ult.rid)),
          )
          .replace("{d}", String(Math.max(0, ult.deadline - state.day)))
          .replace(
            "{g}",
            String(globalThis.YeniUfuklarData.army.ULTIMATUM?.goal ?? 25),
          ),
      )}</p>`
    : "";
  if (!wars.length && !recovery) {
    panel.hidden = false;
    list.innerHTML = `${ultHtml}<p class="war-empty">${escapeHtml(
      globalThis.YeniUfuklarData.i18n.t("war.none"),
    )}</p>`;
    return;
  }
  panel.hidden = false;

  const t = globalThis.YeniUfuklarData.i18n.t;
  const fmt = (n) => Number(n || 0).toLocaleString(numberLocale());
  const isoOf = warApi.isoFor;

  const cards = wars
    .map((w) => {
      const aIso = w.attacker.iso;
      const dIso = w.defender.iso;
      const aSide = w.sides[aIso];
      const dSide = w.sides[dIso];
      const playerIso = isoOf(state.countryId);
      const isAttacker = playerIso === aIso;
      const mySide = isAttacker ? aSide : dSide;
      const foeSide = isAttacker ? dSide : aSide;
      const days = Math.max(1, (w.lastDay ?? w.startDay) - w.startDay);
      const totalLoss = (aSide?.casualties || 0) + (dSide?.casualties || 0);
      const powHeld = w.pow[playerIso] || 0;
      const powAgainst = w.pow[isAttacker ? dIso : aIso] || 0;
      const frontPct = Math.round(w.front);
      const dayCost = mySide?.dailyCost || 0;

      const sideRow = (side, label, iso) => {
        if (!side) return "";
        const troops = side.ground + side.air + side.navy;
        return `<div class="war-side${iso === playerIso ? " me" : ""}">
          <span class="war-side-name">${escapeHtml(label)}</span>
          <span class="war-side-troops">${escapeHtml(t("war.troops"))}: <strong>${fmt(troops)}</strong></span>
          <span class="war-stat">${escapeHtml(t("war.casualties"))}: ${fmt(side.casualties || 0)}</span>
          <span class="war-stat">${escapeHtml(t("war.morale"))}: ${Math.round(side.morale)}</span>
          <span class="war-stat">${escapeHtml(t("war.logistics"))}: ${Math.round(side.logistics)}</span>
        </div>`;
      };

      const aName = warSideLabel(w.attacker);
      const dName = warSideLabel(w.defender);
      const myLabel = isAttacker
        ? t("war.you")
        : w.attacker.countryId === state.countryId
          ? t("war.you")
          : aName;
      const foeLabel = isAttacker ? dName : t("war.enemy");

      return `<article class="war-card" data-war-id="${escapeHtml(w.id)}">
        <header class="war-card-head">
          <strong>${escapeHtml(aName)} <span aria-hidden="true">vs</span> ${escapeHtml(dName)}</strong>
          <small>${days} ${escapeHtml(t("war.day"))} · ${escapeHtml(warClockText(w, days))}</small>
        </header>
        <div class="war-front" role="img" aria-label="${escapeHtml(t("war.front"))} ${frontPct}">
          <span class="war-front-fill" data-value="${frontPct}"></span>
          <span class="war-front-num">${frontPct}</span>
        </div>
        <div class="war-sides">
          ${sideRow(aSide, aName + (isAttacker ? ` (${t("war.you")})` : ""), aIso)}
          ${sideRow(dSide, dName + (!isAttacker ? ` (${t("war.you")})` : ""), dIso)}
        </div>
        <dl class="war-meta">
          <div><dt>${escapeHtml(t("war.pow"))}</dt><dd>${fmt(powHeld)} / ${fmt(powAgainst)}</dd></div>
          <div><dt>${escapeHtml(t("war.costDay"))}</dt><dd>${escapeHtml(formatMoney(dayCost))}</dd></div>
          <div><dt>${escapeHtml(t("war.casualties"))}</dt><dd>${fmt(totalLoss)}</dd></div>
        </dl>
        ${!isAttacker ? `<p class="war-note">${escapeHtml(defenseLine(w))}</p>` : ""}
        ${warOfferHtml(w)}
        ${w.allies?.length ? `<p class="war-note">${escapeHtml(t("war.allies").replace("{n}", w.allies.map((x) => `${x.name} (${fmt(x.troops)})`).join(", ")))}</p>` : ""}
        ${w.coalition?.length ? `<p class="war-note">${escapeHtml(t("war.coalitionNote").replace("{n}", w.coalition.map((x) => `${x.name} (${fmt(x.troops)})`).join(", ")))}</p>` : ""}
        ${warStanceHtml(w)}
        <div class="war-actions">
          ${w.mobilized ? "" : `<button type="button" class="ghost-button" data-war-action="mobilize" data-war-id="${escapeHtml(w.id)}" title="${escapeHtml(t("war.mobilizeHint"))}">${escapeHtml(t("war.mobilizeBtn").replace("{c}", formatMoney(warApi.mobilizeCost?.(state) ?? 0)))}</button>`}
          ${isAttacker || w.fortified ? "" : `<button type="button" class="ghost-button" data-war-action="fortify" data-war-id="${escapeHtml(w.id)}" title="${escapeHtml(t("war.fortifyHint"))}">${escapeHtml(t("war.fortifyBtn").replace("{c}", formatMoney(warApi.fortifyCost?.(state) ?? 0)))}</button>`}
          <button type="button" class="ghost-button" data-war-action="peace" data-war-id="${escapeHtml(w.id)}">${escapeHtml(t("war.peace"))}</button>
          <button type="button" class="ghost-button war-danger" data-war-action="surrender" data-war-id="${escapeHtml(w.id)}" ${mySide && (mySide.morale < 40 || (mySide.initial && (mySide.ground + mySide.air + mySide.navy) / mySide.initial < 0.6)) ? "" : "disabled"}>${escapeHtml(t("war.surrenderBtn"))}</button>
        </div>
      </article>`;
    })
    .join("");

  const recov = recovery
    ? `<p class="war-recovery">${escapeHtml(
        t("war.recoveryLeft").replace("{n}", String(recovery)),
      )}</p>`
    : "";

  list.innerHTML = recov + cards;
  // Genişlikler CSSOM ile (CSP style-src 'self' → HTML style öznitesi yasak)
  list.querySelectorAll(".war-front-fill[data-value]").forEach((fill) => {
    fill.style.width = `${fill.dataset.value}%`;
  });
}

// ---- FAZ C7 — Din & Kültür paneli -----------------------------------------
function renderFaith() {
  const box = document.getElementById("faith-body");
  const panel = document.getElementById("faith-panel");
  if (!box || !panel) return;
  const faithApi = globalThis.YeniUfuklarData.faith;
  if (!state || !faithApi) {
    box.innerHTML = "";
    panel.hidden = true;
    return;
  }
  const p = faithApi.profile(state);
  if (!p) {
    panel.hidden = true;
    return;
  }
  panel.hidden = false;
  const t = globalThis.YeniUfuklarData.i18n.t;
  const fmt = (n) => Number(n || 0).toLocaleString(numberLocale());

  const dist = Object.entries(p.distribution || {})
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(
      ([name, v]) =>
        `<span class="faith-chip">${escapeHtml(faithWord(name))} <strong>${escapeHtml(formatPercent(v))}</strong></span>`,
    )
    .join("");

  box.innerHTML = `
    <div class="faith-head">
      <span class="faith-mark" aria-hidden="true">🕌</span>
      <span>
        <strong>${escapeHtml(faithWord(p.religion))}</strong>
        <small>${escapeHtml(faithWord(p.culture))}</small>
      </span>
    </div>
    <div class="faith-bars">
      <div class="faith-bar-row">
        <span>${escapeHtml(t("faith.tolerance"))}</span>
        <span class="faith-bar"><i data-value="${Math.round(p.tolerance)}"></i></span>
        <strong>${Math.round(p.tolerance)}</strong>
      </div>
      <div class="faith-bar-row">
        <span>${escapeHtml(t("faith.harmony"))}</span>
        <span class="faith-bar"><i data-value="${Math.round(p.harmony)}"></i></span>
        <strong>${Math.round(p.harmony)}</strong>
      </div>
    </div>
    <div class="faith-dist">${dist || `<small>${escapeHtml(t("faith.noDist"))}</small>`}</div>
    <p class="faith-note">${escapeHtml(t("faith.sentCount"))}: <strong>${fmt(p.sentCount)}</strong> · ${escapeHtml(t("faith.envoyBtn"))} → ${escapeHtml(tl("diplomasi kartları", "diplomacy cards"))} · ${escapeHtml(t("faith.bonusRule"))}${p.harmony >= globalThis.YeniUfuklarData.faith.HARMONY_BONUS_AT ? ` (${escapeHtml(t("faith.bonusOn"))})` : ""}</p>
  `;
  // Genişlikler CSSOM ile (CSP style-src 'self' → HTML style öznitesi yasak)
  box.querySelectorAll(".faith-bar i[data-value]").forEach((el) => {
    el.style.width = `${el.dataset.value}%`;
  });
}

// ---- 0.77.0 — Ö32: Esc ile kapatılan karar üst çubukta bekler ----
function renderDecisionBadge() {
  const badge = document.getElementById("decision-badge");
  if (!badge) return;
  const show = Boolean(
    state && !state.ended && currentEvent && !elements.eventDialog.open,
  );
  if (!show) {
    if (!badge.hidden) badge.hidden = true;
    return;
  }
  const text = `⏸ ${i18nApiT("decision.badge")}`;
  const title = i18nApiT("decision.badgeTitle");
  if (badge.textContent !== text) badge.textContent = text;
  if (badge.title !== title) badge.title = title;
  // Görünen metin erişilebilir adın kendisi; açıklama title'da kalır
  // (axe: label-content-name-mismatch).
  if (badge.hasAttribute("aria-label")) badge.removeAttribute("aria-label");
  badge.hidden = false;
}

// ---- Üst çubukta kırmızı uyarı: isyan, iflas, ayaklanma, çöküş sayacı ----
function renderDanger() {
  const badge = document.getElementById("danger-badge");
  if (!badge) return;
  const data = globalThis.YeniUfuklarData;
  const list = state ? (data.unrest?.countdowns?.(state) ?? []) : [];
  if (!list.length) {
    if (!badge.hidden) badge.hidden = true;
    return;
  }
  const t = (key, n) => data.i18n.t(key).replace("{n}", String(n));
  const top = list[0];
  const n = top.days === null ? top.value : top.days;
  const text = `⚠ ${t(`danger.${top.kind}`, n)}`;
  const title = list
    .map((x) => t(`danger.${x.kind}Title`, x.days === null ? x.value : x.days))
    .join("\n");
  if (badge.textContent !== text) badge.textContent = text;
  if (badge.title !== title) badge.title = title;
  // Görünen metin erişilebilir adın kendisi, ayrıntı title'da
  // (axe: label-content-name-mismatch).
  if (badge.hasAttribute("aria-label")) badge.removeAttribute("aria-label");
  badge.dataset.kind = top.kind;
  badge.classList.toggle("urgent", top.days !== null && top.days <= 2);
  badge.hidden = false;
}

// ---- FAZ C8 — isyan / protesto paneli ------------------------------------
function renderUnrest() {
  const U = globalThis.YeniUfuklarData.unrest;
  const i18n = globalThis.YeniUfuklarData.i18n;
  const t = (key) => i18n.t(key);
  const panel = document.getElementById("unrest-panel");
  const box = document.getElementById("unrest-body");
  if (!panel || !box) return;
  const active = state?.unrest?.active;
  if (!active || !U) {
    panel.hidden = true;
    box.innerHTML = "";
    return;
  }
  const type = U.TYPES.find((x) => x.id === active.type);
  const days = active.days ?? 0;
  // 0.90.0 — cevapsız protestonun süresi zorluğa göre (Kolay 3, Normal 4,
  // Zor 5 gün); eskiden hep 7 yazıyordu.
  const limit = U.daysLimit?.(state) ?? U.ESCALATION_DAYS;
  const left = Math.max(0, limit - days);
  panel.hidden = false;
  box.innerHTML = `
    <div class="faith-head">
      <span class="faith-mark" aria-hidden="true">${type?.icon ?? "⚠"}</span>
      <span>
        <strong>${escapeHtml(type?.title ?? t("unrest.title"))}</strong>
        <small>${escapeHtml(t("unrest.severity"))}: ${active.severity}/3 · ${escapeHtml(
          t("unrest.dayCount"),
        )}: ${days}/${limit}</small>
      </span>
    </div>
    <p class="faith-note">${escapeHtml(type?.cause(state) ?? "")}</p>
    <p class="faith-note">${escapeHtml(t("unrest.demands"))}: <strong>${escapeHtml(
      type?.demands ?? "—",
    )}</strong></p>
    <p class="faith-note">${escapeHtml(t("unrest.escalateIn"))}: <strong>${left}</strong></p>
    <button type="button" class="ghost-button" data-action="unrest-open">${escapeHtml(
      t("unrest.solve"),
    )}</button>`;
  for (const el of box.querySelectorAll("[data-value]")) {
    el.style.width = `${el.dataset.value}%`;
  }
}

// 0.22.0/0.24.0 — afetteki bakanlıklar bakanlık listesindeki adla (İçişleri,
// Sağlık…); eskiden uzmanlık alanı adı (Asayiş ve İç Güvenlik…) yazıyordu.
function disasterMinistryNames(report) {
  const i18n = globalThis.YeniUfuklarData.i18n;
  return (
    (report?.ministries ?? [])
      .map((m) => {
        const ministry = globalThis.YeniUfuklarData.ministers?.MINISTRIES?.find(
          (entry) => entry.domain === m,
        );
        const key = ministry ? `ministry.${ministry.id}` : `expertise.${m}`;
        const label = i18n.t(key);
        return label === key ? m : label;
      })
      .join(", ") || "—"
  );
}

// ---- FAZ C9 — doğal afet paneli ------------------------------------------
function renderDisaster() {
  const D = globalThis.YeniUfuklarData.disaster;
  const i18n = globalThis.YeniUfuklarData.i18n;
  const t = (key) => i18n.t(key);
  const panel = document.getElementById("disaster-panel");
  const box = document.getElementById("disaster-body");
  if (!panel || !box) return;
  const report = state ? D?.latestReport?.(state) : null;
  if (!report) {
    panel.hidden = true;
    box.innerHTML = "";
    return;
  }
  const active = state.disaster?.active;
  panel.hidden = false;
  box.innerHTML = `
    <div class="faith-head">
      <span class="faith-mark" aria-hidden="true">${report.icon ?? "⚠"}</span>
      <span>
        <strong>${escapeHtml(report.title)}</strong>
        <small>${escapeHtml(report.countryName)} · ${escapeHtml(report.city)}</small>
      </span>
    </div>
    <div class="disaster-stats">
      <span>${escapeHtml(t("disaster.deaths"))}: <strong>${report.deaths}</strong></span>
      <span>${escapeHtml(t("disaster.damage"))}: <strong>${escapeHtml(formatMoney(report.damage))}</strong></span>
      <span>${escapeHtml(t("disaster.severity"))}: <strong>${report.severity}/3</strong></span>
    </div>
    ${
      report.domestic
        ? `<p class="faith-note">${escapeHtml(t("disaster.ministries"))}: <strong>${escapeHtml(
            disasterMinistryNames(report),
          )}</strong> · ${escapeHtml(t("disaster.response"))}: <strong>${escapeHtml(
            formatPercent(
              Number.isFinite(report.responseScore) ? report.responseScore : 0,
            ),
          )}</strong></p>`
        : ""
    }
    ${
      active
        ? `<p class="faith-note">${escapeHtml(t("disaster.reconstruction"))}: <strong>${escapeHtml(
            t("disaster.daysLeft")
              .replace("{l}", String(active.left))
              .replace("{t}", String(active.reconstructionDays)),
          )}</strong></p>`
        : `<p class="faith-note">${escapeHtml(t("disaster.reconstructionDone"))}</p>`
    }
    <button type="button" class="ghost-button" data-action="disaster-open">${escapeHtml(
      t("disaster.openReport"),
    )}</button>`;
}

// ---- FAZ C11 — AI hedefleri ve memnuniyet paneli -------------------------
function renderAiGoals() {
  const A = globalThis.YeniUfuklarData.aiGoals;
  const i18n = globalThis.YeniUfuklarData.i18n;
  const t = (key) => i18n.t(key);
  const box = document.getElementById("ai-body");
  if (!box) return;
  if (!state || !A) {
    box.innerHTML = `<div class="leaderboard-empty">${escapeHtml(t("ai.empty"))}</div>`;
    return;
  }
  // Oyuncu + rakipler — AYNI rapor fonksiyonu (ayrıcalık yok).
  const ids = [
    state.countryId,
    ...(state.rivals ?? []).map((r) => r.id).slice(0, 5),
  ];
  box.innerHTML = ids
    .map((id) => {
      const rep = A.report(state, id);
      const isPlayer = id === state.countryId;
      const name = isPlayer
        ? (countryById(id)?.shortName ?? id) + ` · ${tl("SEN", "YOU")}`
        : ((state.rivals ?? []).find((r) => r.id === id)?.name ?? id);
      const sat = rep.satisfaction;
      const tone = sat >= 65 ? "good" : sat >= 40 ? "mid" : "low";
      const goals = rep.goals
        .map(
          (g) =>
            `<span class="ai-goal" title="${escapeHtml(`${g.label}: ${Math.round(g.current)}/${g.target}`)}">${g.icon} ${escapeHtml(g.label)} ${escapeHtml(formatPercent(Math.round(g.progress * 100)))}</span>`,
        )
        .join("");
      return `<div class="ai-row${isPlayer ? " is-player" : ""}">
        <span class="ai-name">${escapeHtml(name)}</span>
        <span class="ai-sat ${tone}">${sat}</span>
        <span class="ai-goals">${goals || `<i>${escapeHtml(t("ai.noGoals"))}</i>`}</span>
      </div>`;
    })
    .join("");
}

// ---- FAZ C12 — dünya haberleri paneli ------------------------------------
function renderNews() {
  const N = globalThis.YeniUfuklarData.news;
  const i18n = globalThis.YeniUfuklarData.i18n;
  const t = (key) => i18n.t(key);
  const box = document.getElementById("news-body");
  if (!box) return;
  const list = Array.isArray(state?.news) ? state.news : [];
  if (!N || !list.length) {
    box.innerHTML = `<div class="leaderboard-empty">${escapeHtml(t("news.empty"))}</div>`;
    return;
  }
  const catLabel = (id) => {
    const c = N.CATEGORIES.find((x) => x.id === id);
    return c ? `${c.icon} ${t("news.cat." + c.id)}` : id;
  };
  box.innerHTML = list
    .slice(0, 12)
    .map(
      (
        n,
      ) => `<article class="news-item" data-category="${escapeHtml(n.category)}">
        <span class="news-cat">${escapeHtml(catLabel(n.category))}</span>
        <span class="news-day">${tl("GÜN", "DAY")} ${String(n.day).padStart(2, "0")}</span>
        ${n.countryName ? `<span class="news-country">${escapeHtml(n.countryName)}</span>` : ""}
        <p class="news-text">${escapeHtml(n.text)}</p>
      </article>`,
    )
    .join("");
}

// ---- Yasa kartları -------------------------------------------------------
function lawEffectText(option) {
  const t = (key) => globalThis.YeniUfuklarData.i18n.t(key);
  const e = option.effects ?? {};
  const parts = [];
  if (e.money) {
    // 0.70.0 — B15: tutarın yanında günlük gelire oranı da yazılır; geç
    // oyunda "₺1,2 milyar/gün" tek başına büyük mü küçük mü belli değildi.
    const amount = price(e.money);
    const income = state ? Math.max(0, Number(ratesFor(state).money) || 0) : 0;
    const share =
      income > 0 ? (Math.abs(amount) / income) * 100 * Math.sign(amount) : null;
    const pct =
      share === null
        ? ""
        : formatPercent(
            (Math.round(share * 10) / 10).toLocaleString(tl("tr-TR", "en-US")),
          );
    const shareText = pct
      ? tl(` (gelire oranı ${pct})`, ` (${pct} of income)`)
      : "";
    parts.push(
      `${t("laws.fx.money")} ${formatMoney(amount, { signed: true })}/${t("laws.fx.day")}${shareText}`,
    );
  }
  for (const key of ["food", "science"]) {
    if (e[key])
      parts.push(
        `${t(`laws.fx.${key}`)} ${e[key] > 0 ? "+" : ""}${e[key]}/${t("laws.fx.day")}`,
      );
  }
  // 0.81.0 — Ö20: istikrar ayda yazılır (kazanç 10, bedel 15 günde bir
  // işler; "−1/10 gün" ile "+2/10 gün" yan yana kıyaslanamıyordu).
  const monthly =
    globalThis.YeniUfuklarData.laws.optionStabilityPerMonth(option);
  if (monthly)
    parts.push(
      `${t("laws.fx.stability")} ${monthly > 0 ? "+" : "−"}${Math.abs(monthly)}/${t("laws.fx.month")}`,
    );
  return parts.length ? parts.join(" · ") : t("laws.fx.none");
}

// 0.81.0 — Ö20: yasaların meclis uyarısı. Ayda istikrar eksideyse kaç
// günde destek %50'nin altına iner; altındaysa dönüşün de geçmeyeceği.
function lawOutlookText(view) {
  if (!view || !(view.monthly < 0)) return "";
  const t = (key) => globalThis.YeniUfuklarData.i18n.t(key);
  const m = String(Math.abs(view.monthly));
  if (view.blocked) return t("laws.outlookBlocked").replace("{m}", m);
  if (view.supportDropDays)
    return t("laws.outlookDrop")
      .replace("{m}", m)
      .replace("{d}", String(view.supportDropDays));
  return t("laws.outlook").replace("{m}", m);
}

function renderLaws() {
  const list = document.getElementById("laws-list");
  if (!list) return;
  const data = globalThis.YeniUfuklarData;
  const t = (key) => data.i18n.t(key);
  if (!state) {
    list.innerHTML = `<div class="leaderboard-empty">${escapeHtml(t("laws.empty"))}</div>`;
    return;
  }
  data.laws.normalizeState(state);
  if (groupHidden("devlet")) {
    clearEconomyNode(list);
    return;
  }
  const support = data.politics?.parliamentSupport?.(state) ?? 100;
  const signature = `${state.day}|${state.money >= data.laws.costOf(state)}|${JSON.stringify(state.laws)}|${state.ended}|${t("laws.title")}|${formatMoney(1)}|${support}`;
  if (list.dataset.signature === signature) return;
  list.dataset.signature = signature;
  // 0.25.0 — sadeleştirme: "hazine yetmiyor" beş kartta ayrı ayrı yazmak
  // yerine listenin başında bir kez; etkisi olmayan seçenekte etki satırı yok.
  const noneText = t("laws.fx.none");
  const moneyNote =
    state.money < data.laws.costOf(state)
      ? `<small class="law-note law-note-all">${escapeHtml(t("laws.noMoney"))}</small>`
      : "";
  // 0.39.0 — meclis desteği listenin başında.
  // 0.81.0 — Ö20: aynı satırda yasaların ayda istikrarı ve meclis
  // uyarısı (yeni düğüm yok).
  const outlookText = lawOutlookText(data.laws.outlook(state));
  const supportNote = `<small class="law-note law-note-all${support < 50 || outlookText ? " is-low" : ""}">${escapeHtml(t("laws.support").replace("{s}", String(support)) + (outlookText ? ` · ${outlookText}` : ""))}</small>`;
  list.innerHTML =
    supportNote +
    moneyNote +
    data.laws.LAWS.map((law) => {
      const current = state.laws[law.id];
      const wait = data.laws.daysUntilChange(state, law.id);
      const active = data.laws.optionOf(law, current);
      const buttons = law.options
        .map((option) => {
          const isCurrent = option.id === current;
          const gate = data.laws.canChange(state, law.id, option.id);
          const disabled = isCurrent || !gate.ok;
          // Ö20: bu seçeneğe geçilirse meclis uyarısı ipucunda.
          const warn = isCurrent
            ? ""
            : lawOutlookText(data.laws.preview(state, law.id, option.id));
          const tip = warn
            ? `${lawEffectText(option)} · ${warn}`
            : lawEffectText(option);
          return `<button type="button" class="law-option${isCurrent ? " active" : ""}" data-law="${escapeHtml(law.id)}" data-option="${escapeHtml(option.id)}" aria-pressed="${isCurrent}" ${disabled ? "disabled" : ""} title="${escapeHtml(tip)}">${escapeHtml(t(`laws.${law.id}.${option.id}`))}</button>`;
        })
        .join("");
      const note = wait > 0 ? t("laws.wait").replace("{n}", String(wait)) : "";
      const effect = lawEffectText(active);
      return `<div class="law-row" data-law-row="${escapeHtml(law.id)}">
      <div class="law-head"><span class="law-icon" aria-hidden="true">${law.icon}</span><strong>${escapeHtml(t(`laws.${law.id}`))}</strong></div>
      <div class="law-options" role="group" aria-label="${escapeHtml(t(`laws.${law.id}`))}">${buttons}</div>
      ${effect && effect !== noneText ? `<small class="law-effect">${escapeHtml(effect)}</small>` : ""}
      ${note ? `<small class="law-note">${escapeHtml(note)}</small>` : ""}
    </div>`;
    }).join("");
}

// 0.41.0 — kişisel zafer hedefi kartı ve süren kongre kararı.
function renderGoal() {
  const box = document.getElementById("goal-body");
  const G = globalThis.YeniUfuklarData.goals;
  if (!box || !G) return;
  if (!state) {
    if (box.innerHTML) box.innerHTML = "";
    return;
  }
  const pick = globalThis.YeniUfuklarData.i18n.pick;
  const v = G.view(state);
  let html;
  if (v && !v.done && !v.failed) {
    html = `<p><strong>${escapeHtml(`${v.goal.icon} ${pick(v.goal.name)}`)}</strong></p>
      <p class="goal-text">${escapeHtml(pick(v.text ?? v.goal.text))}</p>
      <p class="goal-progress">${escapeHtml(goalProgressText(v))}</p>
      <button type="button" class="small-action" data-goal-drop>${escapeHtml(tl("Hedeften vazgeç", "Drop the goal"))}</button>`;
  } else {
    const done = v?.done
      ? `<p class="goal-done">${escapeHtml(tl(`🏆 Son hedefin tamam: ${pick(v.goal.name)}`, `🏆 Last goal reached: ${pick(v.goal.name)}`))}</p>`
      : v?.failed
        ? `<p class="goal-text">${escapeHtml(tl(`Son hedefe ulaşılamadı: ${pick(v.goal.name)}`, `Last goal missed: ${pick(v.goal.name)}`))}</p>`
        : `<p class="goal-text">${escapeHtml(tl("Oyun sonsuz. İstersen kendine 10 yıllık bir hedef koy; ulaşınca zafer penceresi açılır ve oyun sürer.", "The game is endless. Set yourself a 10-year goal if you like; reaching it opens a victory window and the game goes on."))}</p>`;
    // 0.95.0 — madde 72 / Ö39: uzun cümleli <select> yerine kart
    // listesi: her hedefin adı, koşulu, bu ülkedeki önizlemesi ve "Seç"
    // (koşul düz metin: DOM bütçesi için hedef başına üç düğüm).
    const options = G.GOALS.map((g) => {
      const name = `${g.icon} ${pick(g.name)}`;
      const preview = goalPreviewText(G.preview?.(state, g.id));
      return `<li class="goal-option"><strong>${escapeHtml(name)}</strong>${escapeHtml(pick(g.text))}${preview ? ` ${escapeHtml(preview)}` : ""}<button type="button" class="small-action" data-goal-choose="${escapeHtml(g.id)}" aria-label="${escapeHtml(tl(`Hedefi seç: ${pick(g.name)}`, `Set the goal: ${pick(g.name)}`))}">${escapeHtml(tl("Seç", "Choose"))}</button></li>`;
    }).join("");
    html = `${done}<ul class="goal-options" aria-label="${escapeHtml(tl("Hedefler", "Goals"))}">${options}</ul>`;
  }
  if (!box.querySelector("[data-part=goal]"))
    box.innerHTML =
      '<div data-part="goal"></div><p class="goal-congress" data-part="congress" hidden></p>';
  const goalBox = box.querySelector("[data-part=goal]");
  if (goalBox.dataset.html !== html) {
    goalBox.dataset.html = html;
    goalBox.innerHTML = html;
  }
  const C = globalThis.YeniUfuklarData.congress;
  const res = C?.active?.(state);
  const line = box.querySelector("[data-part=congress]");
  const text = res
    ? tl(
        `🏛 Süren kongre kararı: ${res.name.tr} (${res.text.tr}) · ${state.congress.active.until - state.day} gün`,
        `🏛 Congress resolution in force: ${res.name.en} (${res.text.en}) · ${state.congress.active.until - state.day} days`,
      )
    : "";
  if (line.textContent !== text) line.textContent = text;
  line.hidden = !res;
}

// 0.39.0 — meclis kartı. 0.46.0 — seçimler kaldırıldı; kart yalnız meclis
// desteğini ve neyin onu oluşturduğunu gösterir.
const POL_PART = {
  stability: ["İstikrar", "Stability"],
  factions: ["Hizipler", "Factions"],
  obstruct: ["Tıkayan hizip", "Obstructing faction"],
};
function renderPolitics() {
  const box = document.getElementById("politics-body");
  const P = globalThis.YeniUfuklarData.politics;
  if (!box || !P) return;
  if (!state) {
    if (box.innerHTML) box.innerHTML = "";
    return;
  }
  const v = P.view(state);
  const en = globalThis.YeniUfuklarData.i18n.getLang?.() === "en";
  const pct = (x) => (en ? `${x}%` : `%${String(x).replace(".", ",")}`);
  const parts = v.parts
    .map(
      (p) =>
        `<li><span>${escapeHtml(POL_PART[p.key]?.[en ? 1 : 0] ?? p.key)}</span><strong class="${p.value >= 0 ? "pos" : "neg"}">${p.value > 0 ? "+" : ""}${String(p.value).replace(".", en ? "." : ",")}</strong></li>`,
    )
    .join("");
  const head = tl(
    `Meclis desteği ${pct(v.support)}`,
    `Parliament support ${pct(v.support)}`,
  );
  const note = tl(
    `Yasa ve vergi değişikliği %${v.pass} destekle geçer. Hizipleri memnun ve istikrarı yüksek tutmak desteği artırır; yasa talebi karşılanmayan hizip meclisi tıkar.`,
    `Law and tax changes pass with ${v.pass}% support. Happy factions and high stability raise it; a faction whose law demand is ignored blocks parliament.`,
  );
  const html = `<p class="politics-head"><strong class="${v.support < v.pass ? "neg" : "pos"}">${escapeHtml(head)}</strong></p>
    ${parts ? `<ul class="politics-parts">${parts}</ul>` : ""}
    <p class="politics-support">${escapeHtml(note)}</p>`;
  if (box.innerHTML !== html) box.innerHTML = html;
}

// ---- Ülke kimliği --------------------------------------------------------
function renderIdentity() {
  const data = globalThis.YeniUfuklarData;
  const label = document.getElementById("identity-label");
  const detail = document.getElementById("identity-detail");
  if (!state || !data.laws) {
    if (label) label.textContent = "—";
    if (detail) detail.textContent = "";
    return;
  }
  // 0.50.0 — oyuncunun lideri ve iki özelliği.
  const leader = data.leaders?.view?.(state);
  const leaderName = document.getElementById("leader-name");
  const leaderTraits = document.getElementById("leader-traits");
  if (leader && leaderName && leaderTraits) {
    if (leaderName.textContent !== leader.name)
      leaderName.textContent = leader.name;
    const text = leader.traits
      .map((tr) => `${tr.icon} ${tr.name}: ${tr.effect}`)
      .join(" · ");
    if (leaderTraits.textContent !== text) leaderTraits.textContent = text;
  }
  const identity = data.laws.identity(state);
  if (label && label.textContent !== identity.label)
    label.textContent = identity.label;
  if (detail && detail.textContent !== identity.detail)
    detail.textContent = identity.detail;
  // Üst çubuktaki ülke düğmesi: başkent yerine yönetim tipi.
  if (
    elements.countryCapital &&
    elements.countryCapital.textContent !== identity.label
  )
    elements.countryCapital.textContent = identity.label;
  if (elements.countryPill)
    elements.countryPill.title = `${identity.label} — ${identity.detail}`;
}

// Devlet sekmesinde "Bekleyen kararlar" dışında bekleyen işler (0.20.0).
function devletElsewhereText() {
  const data = globalThis.YeniUfuklarData;
  if (!state || !data?.i18n) return "";
  const t = data.i18n.t;
  const parts = [];
  const proposals = data.ministers?.pendingProposals?.(state)?.length ?? 0;
  if (proposals)
    parts.push(t("decisions.ew.proposals").replace("{n}", String(proposals)));
  if (state.council?.card) parts.push(t("decisions.ew.council"));
  if (state.society?.proposal) parts.push(t("decisions.ew.incentive"));
  const requests = state.society?.requests?.length ?? 0;
  if (requests)
    parts.push(t("decisions.ew.requests").replace("{n}", String(requests)));
  return parts.length
    ? t("decisions.ew.lead").replace("{list}", parts.join(" · "))
    : "";
}

// ---- Dönüşte bekleyen kararlar ------------------------------------------
function decisionCardsHtml() {
  const data = globalThis.YeniUfuklarData;
  const t = (key) => data.i18n.t(key);
  const cards = state?.pendingDecisions ?? [];
  if (!cards.length)
    return `<div class="leaderboard-empty">${escapeHtml(t("decisions.empty"))}</div>`;
  return cards
    .map((card) => {
      const target = card.target
        ? card.kind === "faction"
          ? t(`fac.${card.target}`)
          : (countryById(card.target)?.shortName ?? card.target)
        : "";
      const title = t(`decisions.${card.kind}.title`).replace("{x}", target);
      const detail = t(`decisions.${card.kind}.detail`).replace("{x}", target);
      const choices = data.returnDecisions
        .choicesFor(card)
        .map((choice) => {
          const ok = data.returnDecisions.canChoose(state, card, choice);
          const cost = choice.money
            ? ` · ${formatMoney(choice.money, { signed: true })}`
            : "";
          return `<button type="button" class="ghost-button decision-choice" data-card="${escapeHtml(card.id)}" data-choice="${escapeHtml(choice.id)}" ${ok ? "" : "disabled"}>${escapeHtml(t(`decisions.${card.kind}.${choice.id}`))}${escapeHtml(cost)}</button>`;
        })
        .join("");
      return `<article class="decision-card"><strong>${escapeHtml(title)}</strong><p>${escapeHtml(detail)}</p><div class="decision-choices">${choices}</div></article>`;
    })
    .join("");
}

// 0.90.0 — Ö31: Normal'de danışmanın acil gıda ithalatı önerisi.
function foodOfferCardHtml() {
  if (typeof foodOfferOpen !== "function" || !foodOfferOpen()) return "";
  const quote = foodImportQuote();
  const left = foodDaysLeft();
  const when =
    left <= 0
      ? tl("Gıda stokları bitti", "Food stocks have run out")
      : tl(`Gıda ${left} gün içinde bitiyor`, `Food runs out in ${left} days`);
  // 0.0.0-a26 — Y1: tutarın yanında "≈N günlük gelir"; hazine tam teklife
  // yetmezse alınabilen miktar yazılır.
  const short = !quote.ok;
  const days = incomeDaysText(quote.cost);
  const partial = quote.partial
    ? tl(
        ` Hazine ${quote.full} gıdanın tamamına yetmiyor; yettiği kadar alınır.`,
        ` The treasury cannot cover all ${quote.full} food; it buys what it can.`,
      )
    : "";
  return `<article class="decision-card food-offer"><strong>🌾 ${escapeHtml(tl("Danışman: acil gıda ithalatı", "Advisor: emergency food import"))}</strong><p>${escapeHtml(`${when}. ${tl(`Kabine ${quote.amount} gıdayı ${formatMoney(quote.cost)}${days} karşılığında getirtebilir; açlık her gün istikrar düşürür.`, `The cabinet can bring in ${quote.amount} food for ${formatMoney(quote.cost)}${days}; hunger costs stability every day.`)}${partial}`)}</p><div class="decision-choices"><button type="button" class="small-action" data-food-offer="accept" ${short ? "disabled" : ""}>${escapeHtml(tl(`İthal et (${formatMoney(quote.cost)})`, `Import (${formatMoney(quote.cost)})`))}</button><button type="button" class="ghost-button" data-food-offer="dismiss">${escapeHtml(tl("Şimdilik değil", "Not now"))}</button></div></article>`;
}

function renderDecisions() {
  const list = document.getElementById("decisions-list");
  const count = document.getElementById("decisions-count");
  const html = decisionCardsHtml();
  const offer = foodOfferCardHtml();
  // 0.20.0: Devlet rozeti bakan önerilerini, kabine kartını, teşvik önerisini
  // ve yardım isteklerini de sayar; panel "bekleyen karar yok" deyip rozetle
  // çelişmesin diye bunların nerede beklediği burada yazılır.
  const elsewhere = devletElsewhereText();
  const cardsHtml =
    offer && !state?.pendingDecisions?.length ? offer : `${offer}${html}`;
  const panelHtml = elsewhere
    ? `${cardsHtml}<p class="decisions-elsewhere">${escapeHtml(elsewhere)}</p>`
    : cardsHtml;
  if (list && list.innerHTML !== panelHtml) list.innerHTML = panelHtml;
  if (count)
    count.textContent = String(
      (state?.pendingDecisions?.length ?? 0) + (offer ? 1 : 0),
    );
  const dialogList = document.getElementById("return-list");
  if (dialogList && dialogList.innerHTML !== html) dialogList.innerHTML = html;
}

// ---- 1. aşama: merkez bankası, ürün ticareti, piyasalar ---------------------
const BANK_LABEL_KEYS = {
  kdv: "bank.src.kdv",
  gelir: "bank.src.gelir",
  kurumlar: "bank.src.kurumlar",
  tuketim: "bank.src.tuketim",
  gumruk: "bank.src.gumruk",
  emlak: "bank.src.emlak",
  ithalatVergisi: "bank.src.ithalatVergisi",
  ihracatVergisi: "bank.src.ihracatVergisi",
  trafikCezasi: "bank.src.trafikCezasi",
  vergiCezasi: "bank.src.vergiCezasi",
  yasalar: "bank.src.yasalar",
  ticaret: "bank.src.ticaret",
  ihracat: "bank.src.ihracat",
  maden: "bank.src.maden",
  basim: "bank.src.basim",
  rezerv: "bank.src.rezerv",
  ordu: "bank.src.ordu",
  savas: "bank.src.savas",
  yatirim: "bank.src.yatirim",
  arastirma: "bank.src.arastirma",
  sondaj: "bank.src.sondaj",
  tesvik: "bank.src.tesvik",
  sosyal: "bank.src.sosyal",
  yardim: "bank.src.yardim",
  kabine: "bank.src.kabine",
  hedef: "bank.src.hedef",
  mega: "bank.src.mega",
  oneri: "bank.src.oneri",
  borc: "bank.src.borc",
  ithalat: "bank.src.ithalat",
  enflasyon: "bank.src.enflasyon",
  afet: "bank.src.afet",
  olaylar: "bank.src.olaylar",
  casusluk: "bank.src.casusluk",
  diger: "bank.src.diger",
};

// 0.95.0 — yüzde işareti dile göre (EN "36.9%"; eskiden "%36.9").
function pctText(value, digits = 1) {
  if (!Number.isFinite(value)) return "—";
  return formatPercent(
    value.toLocaleString(numberLocale(), {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    }),
  );
}

function signedPct(ratio) {
  const value = ratio * 100;
  const text = pctText(Math.abs(value), 1);
  return `${value > 0.05 ? "▲" : value < -0.05 ? "▼" : "•"} ${text}`;
}

function localRateText(amount, symbol) {
  const lang =
    globalThis.YeniUfuklarData.i18n?.getLang?.() === "en" ? "en-US" : "tr-TR";
  return `${symbol}${amount.toLocaleString(lang, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

// Üst çubuktaki enflasyon kartı: yıllık enflasyon ve 1 $ kaç yerel para.
function renderInflationCard() {
  const value = document.getElementById("inflation-value");
  const trend = document.getElementById("inflation-trend");
  if (!value || !state) return;
  const data = globalThis.YeniUfuklarData;
  const inflation = data.currency?.inflationOf?.(state);
  // Kutuya sığsın diye tam sayı; ayrıntı merkez bankası panelinde.
  const text = pctText(inflation, 0);
  if (value.textContent !== text) value.textContent = text;
  if (trend) {
    const info = data.currency?.infoFor?.(state.countryId);
    const rate = data.currency?.usdRate?.(state);
    const usdCountry = info?.code === "USD";
    const amount = usdCountry
      ? 1 / (data.markets?.price?.(state, "eurusd") || 1.08)
      : rate;
    const fx =
      info && Number.isFinite(amount)
        ? localRateText(amount, usdCountry ? "€" : info.symbol)
        : "—";
    if (trend.textContent !== fx) trend.textContent = fx;
    const title = `1 $ = ${fx}`;
    if (trend.title !== title) trend.title = title;
    trend.classList.toggle(
      "negative",
      (data.centralBank?.printBoost?.(state) ?? 0) > 5,
    );
  }
}

// 4. aşama — silah pazarı ve paralı asker paneli. Dinamik içerik yalnız
// Ordu grubu açıkken çizilir (DOM küçük kalsın).
function renderArmy() {
  const data = globalThis.YeniUfuklarData;
  const army = data.army;
  if (!army || !state) return;
  const table = document.getElementById("arms-table");
  if (!table) return;
  const i18n = data.i18n;
  const t = i18n.t;
  const en = i18n.getLang?.() === "en";
  const snap = army.snapshot(state);
  const fmt = (n) =>
    new Intl.NumberFormat(en ? "en-US" : "tr-TR", {
      maximumFractionDigits: 0,
    }).format(Math.round(n));
  const status = document.getElementById("arms-status");
  const modelSel = document.getElementById("arms-model");
  const packSel = document.getElementById("merc-pack");
  if (typeof activeSideTab === "string" && activeSideTab !== "ordu") {
    clearEconomyNode(table);
    clearEconomyNode(modelSel);
    clearEconomyNode(packSel);
    if (status) status.textContent = "";
    return;
  }
  const parts = [
    t("army.powerTitle").replace("{p}", fmt(snap.equipPower)) + ".",
    snap.atWar
      ? t("army.st.war")
          .replace("{d}", String(snap.warDays))
          .replace("{i}", String(snap.warInflation))
          .replace("{t}", String(Math.round(snap.tradeFactor * 100)))
      : t("army.st.peace"),
  ];
  if (snap.sanctions)
    parts.push(
      t("army.st.sanctions")
        .replace("{c}", snap.sanctions.by.join(", "))
        .replace("{d}", String(snap.sanctions.left)),
    );
  if (snap.mercs.count > 0)
    parts.push(
      t("army.st.mercs")
        .replace("{n}", fmt(snap.mercs.count))
        .replace("{m}", String(snap.mercs.morale))
        .replace("{p}", formatMoney(snap.mercs.daily)),
    );
  if (snap.upkeep.arms > 0)
    parts.push(
      t("army.st.upkeep").replace("{u}", formatMoney(snap.upkeep.arms)),
    );
  parts.push(t("army.note"));
  if (status) status.textContent = parts.join(" ");
  const sig = [
    state.day,
    en,
    state.countryId,
    snap.arms.map((m) => `${m.owned}${m.block ?? ""}`).join(","),
    snap.mercs.count,
    Math.round(state.money / 10),
  ].join("|");
  if (table.dataset.signature === sig) return;
  table.dataset.signature = sig;
  const realPrice = (m) =>
    t("army.unitM").replace(
      "{v}",
      new Intl.NumberFormat(en ? "en-US" : "tr-TR", {
        maximumFractionDigits: 1,
      }).format(m.usdM),
    );
  table.innerHTML = `<table class="goods-table arms-table"><thead><tr><th scope="col">${escapeHtml(t("army.col.model"))}</th><th scope="col">${escapeHtml(t("army.col.real"))}</th><th scope="col">${escapeHtml(t("army.col.price"))}</th></tr></thead><tbody>${snap.arms
    .map((m) => {
      const tag = m.block
        ? t(`army.block.${m.block}`)
        : m.domestic
          ? t("army.domestic")
          : "";
      return `<tr${m.block ? ' class="arms-blocked"' : ""}><th scope="row" title="${escapeHtml(`${m.maker} · ${m.ref}`)}">${m.icon} ${escapeHtml(m.name)}${m.owned ? ` <b>×${escapeHtml(fmt(m.owned))}</b>` : ""}${tag ? `<small>${escapeHtml(tag)}</small>` : ""}</th><td>${escapeHtml(realPrice(m))}</td><td title="${escapeHtml(t("army.perUnit").replace("{p}", formatMoney(m.price)).replace("{u}", formatMoney(m.upkeep)))}">${escapeHtml(formatMoney(m.price))}</td></tr>`;
    })
    .join("")}</tbody></table>`;
  const prevModel = modelSel?.value;
  if (modelSel) {
    modelSel.innerHTML = snap.arms
      .filter((m) => !m.block)
      .map(
        (m) =>
          `<option value="${escapeHtml(m.id)}">${escapeHtml(
            t("army.optModel")
              .replace("{m}", m.name)
              .replace("{n}", String(m.batch))
              .replace("{c}", formatMoney(m.batchCost)),
          )}</option>`,
      )
      .join("");
    if ([...modelSel.options].some((o) => o.value === prevModel))
      modelSel.value = prevModel;
  }
  const prevPack = packSel?.value;
  if (packSel) {
    packSel.innerHTML = snap.packs
      .map(
        (p) =>
          `<option value="${escapeHtml(p.id)}">${escapeHtml(
            t("army.optPack")
              .replace("{p}", p.name)
              .replace("{n}", fmt(p.size))
              .replace("{c}", formatMoney(p.upfront))
              .replace("{d}", formatMoney(p.daily)),
          )}</option>`,
      )
      .join("");
    if ([...packSel.options].some((o) => o.value === prevPack))
      packSel.value = prevPack;
  }
  const dismiss = document.getElementById("merc-dismiss");
  if (dismiss) dismiss.disabled = state.ended || snap.mercs.count <= 0;
  for (const id of ["arms-buy", "merc-hire"]) {
    const btn = document.getElementById(id);
    if (btn) btn.disabled = Boolean(state.ended);
  }
}

// 5. aşama — toplum paneli (Devlet grubu): nüfus yapısı, teşvik önerisi,
// yardım istekleri. İçerik yalnız Devlet grubu açıkken çizilir.
function renderSociety() {
  const data = globalThis.YeniUfuklarData;
  const soc = data.society;
  const body = document.getElementById("society-body");
  if (!soc || !state || !body) return;
  if (typeof activeSideTab === "string" && activeSideTab !== "devlet") {
    clearEconomyNode(body);
    return;
  }
  const t = data.i18n.t;
  const en = data.i18n.getLang?.() === "en";
  const snap = soc.snapshot(state);
  const dec = (v, d = 1) =>
    new Intl.NumberFormat(en ? "en-US" : "tr-TR", {
      minimumFractionDigits: d,
      maximumFractionDigits: d,
    }).format(v);
  const sig = JSON.stringify([
    state.day,
    en,
    snap.proposal?.id ?? "",
    snap.incentives.map((x) => x.id),
    snap.requests.map((r) => r.id),
    snap.askLeft,
    snap.need,
    Math.round(state.money / 10),
    Math.round(state.food),
  ]);
  if (body.dataset.signature === sig) return;
  body.dataset.signature = sig;
  const fill = (key, values) =>
    Object.entries(values).reduce(
      (out, [k, v]) => out.replaceAll(`{${k}}`, String(v)),
      t(key),
    );
  const delta = (now, base, d = 1) => {
    const diff = now - base;
    if (Math.abs(diff) < 0.5 * 10 ** -d) return "";
    return ` (${diff > 0 ? "+" : "−"}${dec(Math.abs(diff), d)})`;
  };
  const cell = (key, value) =>
    `<div><dt>${escapeHtml(t(key))}</dt><dd>${escapeHtml(value)}</dd></div>`;
  const stats = [
    cell("soc.median", dec(snap.median) + delta(snap.median, snap.base.median)),
    cell(
      "soc.fertility",
      dec(snap.fertility, 2) + delta(snap.fertility, snap.base.fertility, 2),
    ),
    cell("soc.life", dec(snap.life) + delta(snap.life, snap.base.life)),
    cell(
      "soc.ages",
      `${formatPercent(dec(snap.young))} · ${formatPercent(dec(snap.elder))}`,
    ),
    // 0.96.0 — Ö48: genç payı kara asker tavanını, yaşlı payı emeklilik
    // giderini belirler (başlangıca göre fark parantezde).
    cell(
      "soc.pool",
      formatPercent(Math.round(snap.pool.ground * 100)) +
        delta(snap.pool.ground * 100, snap.pool.base * 100, 0),
    ),
    cell("soc.pension", formatPercent(dec(snap.pensionShare))),
    cell(
      "soc.unemployment",
      snap.unemployment === null ? "—" : formatPercent(dec(snap.unemployment)),
    ),
    cell("soc.welfare", `${Math.round(snap.welfare)}/100`),
  ].join("");
  const status = fill("soc.status", {
    p: formatMoney(snap.pension),
    i: formatMoney(snap.incentiveDaily),
    f: formatPercent(Math.round(snap.partnerFactor * 100)),
  });
  let proposal = "";
  if (snap.proposal) {
    const p = snap.proposal;
    proposal = `<div class="soc-card"><p><strong>${escapeHtml(
      fill("soc.proposalTitle", { n: p.name }),
    )}</strong><small>${escapeHtml(
      fill("soc.proposalDetail", {
        c: formatMoney(p.upfront),
        d: formatMoney(p.daily),
        b: dec(p.boost, 2),
        s: dec(snap.incentiveGain ?? 0.5, 1),
        l: p.left,
      }),
    )}</small>${
      p.outlook
        ? `<small>${escapeHtml(
            fill("soc.outlook", {
              y: dec(p.outlook.young),
              c: dec(p.outlook.cap, 0),
              r: dec(p.outlook.pension),
            }),
          )}</small>`
        : ""
    }<small>${escapeHtml(t("soc.refExample").replace("{r}", p.ref))}</small></p><div class="bank-row"><button type="button" class="small-action" data-soc="approve">${escapeHtml(
      t("soc.approve"),
    )}</button><button type="button" class="small-action" data-soc="reject">${escapeHtml(
      t("soc.reject"),
    )}</button></div></div>`;
  }
  const active = snap.incentives.length
    ? `<div class="bank-row"><span>${escapeHtml(fill("soc.active", { s: dec(snap.incentiveStability ?? 0, 1) }))}</span>${snap.incentives
        .map(
          (x) =>
            `<button type="button" class="small-action" data-soc="cancel" data-id="${escapeHtml(x.id)}" title="${escapeHtml(
              fill("soc.cancelTitle", { n: x.name, d: formatMoney(x.daily) }),
            )}">${escapeHtml(`${x.icon} ${x.name} ✕`)}</button>`,
        )
        .join("")}</div>`
    : "";
  const requests = snap.requests
    .map(
      (r) =>
        `<div class="soc-card"><p><strong>${escapeHtml(
          fill(`soc.req.${r.kind}`, { c: r.name, p: r.place }),
        )}</strong><small>${escapeHtml(
          fill("soc.reqDetail", {
            a:
              r.kind === "afet"
                ? formatMoney(r.amount)
                : fill("soc.foodQty", { n: r.amount }),
            l: r.left,
          }),
        )}</small></p><div class="bank-row"><button type="button" class="small-action" data-soc="help" data-id="${escapeHtml(r.id)}">${escapeHtml(
          t("soc.help"),
        )}</button><button type="button" class="small-action" data-soc="decline" data-id="${escapeHtml(r.id)}">${escapeHtml(
          t("soc.decline"),
        )}</button></div></div>`,
    )
    .join("");
  const askTitle =
    snap.askLeft > 0 ? fill("soc.askWait", { d: snap.askLeft }) : "";
  const ask = `<div class="bank-row">${["gida", "afet"]
    .map(
      (kind) =>
        `<button type="button" class="small-action" data-soc="ask" data-kind="${kind}"${
          snap.askLeft > 0 || !snap.need[kind] || state.ended ? " disabled" : ""
        } title="${escapeHtml(askTitle || (snap.need[kind] ? "" : t(`soc.noNeed.${kind}`)))}">${escapeHtml(
          t(`soc.ask.${kind}`),
        )}</button>`,
    )
    .join("")}</div>`;
  body.innerHTML = `<dl class="mil-stats soc-stats">${stats}</dl><p class="bank-note">${escapeHtml(
    status,
  )}</p>${proposal}${active}${requests}${ask}<p class="bank-note">${escapeHtml(
    t("soc.note"),
  )}</p>`;
}

// Ekonomi panelleri yalnız Ekonomi grubu açıkken çizilir; diğer gruplarda
// içerikleri boşaltılır (DOM küçük kalsın, render hızlı kalsın).
function economyPanelsVisible() {
  return typeof activeSideTab !== "string" || activeSideTab === "ekonomi";
}

function clearEconomyNode(node) {
  if (!node || !node.firstChild) return;
  node.replaceChildren();
  delete node.dataset.signature;
  delete node.dataset.html;
}

// 0.98.0 — Ö22: basım onayındaki önce/sonra tablosu. Yalnız onay
// beklerken kurulur; öteki zamanlarda sayfaya düğüm eklemez.
function renderPrintOutlook(row, outlook, t) {
  if (!row) return;
  const old = row.querySelector(".bank-print-table");
  if (!outlook) {
    old?.remove();
    return;
  }
  const info = globalThis.YeniUfuklarData.currency.infoFor(state.countryId);
  const money = (s, units) =>
    globalThis.YeniUfuklarData.currency.format(s, units);
  const usd = (v) =>
    info.code === "USD" ? "$1,00" : localRateText(v, info.symbol);
  const rows = [
    [
      t("bank.pt.money"),
      money(state, outlook.before.money),
      money(outlook.trial, outlook.after.money),
    ],
    [
      t("bank.inflation"),
      pctText(outlook.before.inflation),
      pctText(outlook.after.inflation),
    ],
    ["1 $", usd(outlook.before.usdRate), usd(outlook.after.usdRate)],
    [
      t("bank.pt.stability"),
      String(Math.round(outlook.before.stability)),
      String(Math.round(outlook.after.stability)),
    ],
  ];
  const html = `<table class="bank-print-table"><caption>${escapeHtml(t("bank.pt.caption"))}</caption><tr><th scope="col"></th><th scope="col">${escapeHtml(t("bank.pt.now"))}</th><th scope="col">${escapeHtml(t("bank.pt.after"))}</th></tr>${rows
    .map(
      ([k, a, b]) =>
        `<tr><th scope="row">${escapeHtml(k)}</th><td>${escapeHtml(a)}</td><td>${escapeHtml(b)}</td></tr>`,
    )
    .join("")}</table>`;
  if (old?.dataset.signature === html) return;
  old?.remove();
  row.insertAdjacentHTML("beforeend", html);
  row.querySelector(".bank-print-table").dataset.signature = html;
}

function renderCentralBank() {
  const body = document.getElementById("bank-ledger-body");
  if (!body || !state) return;
  if (!economyPanelsVisible()) {
    for (const id of [
      "bank-ledger-body",
      "bank-stats",
      "bank-reserve-list",
      "bank-rate",
    ])
      clearEconomyNode(document.getElementById(id));
    return;
  }
  const data = globalThis.YeniUfuklarData;
  const bank = data.centralBank;
  if (!bank) return;
  bank.ensure(state);
  const t = (key) => data.i18n.t(key);
  const summary = bank.summary(state);
  if (!summary) return;
  const sig = JSON.stringify([
    summary,
    state.day,
    data.i18n.getLang?.(),
    state.money,
  ]);
  if (body.dataset.signature !== sig) {
    body.dataset.signature = sig;
    const rows = [];
    const addRows = (kind, keys) => {
      for (const key of keys) {
        const today = summary.daily[kind][key] ?? 0;
        const month = summary.monthly[kind][key] ?? 0;
        if (!today && !month) continue;
        rows.push(
          `<tr class="bank-${kind}"><th scope="row">${escapeHtml(t(key === "diger" ? (kind === "income" ? "bank.src.digerGelir" : "bank.src.digerGider") : (BANK_LABEL_KEYS[key] ?? "bank.src.diger")))}</th><td>${escapeHtml(formatMoney(kind === "income" ? today : -today, { signed: Boolean(today) }))}</td><td>${escapeHtml(formatMoney(kind === "income" ? month : -month, { signed: Boolean(month) }))}</td></tr>`,
        );
      }
    };
    // Önce gelirler, sonra giderler; tutarlar işaretli (+/−) ve renkli.
    addRows("income", bank.INCOME);
    addRows("expense", bank.EXPENSE);
    rows.push(
      `<tr class="bank-net"><th scope="row">${escapeHtml(t("bank.net"))}</th><td>${escapeHtml(formatMoney(summary.daily.net, { signed: true }))}</td><td>${escapeHtml(formatMoney(summary.monthly.net, { signed: true }))}</td></tr>`,
    );
    // 0.25.0 — üst çubuktaki hız ile bu defterin bağı: üst çubuk yalnız
    // her gün tekrarlanan kalemleri gösterir; fark tek seferlik kalemlerdir.
    if (Number.isFinite(lastMoneyRate))
      rows.push(
        `<tr class="bank-regular"><th scope="row">${escapeHtml(t("bank.regular"))}</th><td colspan="2">${escapeHtml(t("bank.regularNote").replace("{n}", formatMoney(lastMoneyRate, { signed: true })))}</td></tr>`,
      );
    body.innerHTML = rows.join("");
  }

  const stats = document.getElementById("bank-stats");
  if (stats) {
    const info = data.currency.infoFor(state.countryId);
    const usd = data.currency.usdRate(state);
    const eurusd = data.markets?.price?.(state, "eurusd") ?? 1.08;
    const cells = [
      [t("bank.inflation"), pctText(data.currency.inflationOf(state))],
      [t("bank.printedInflation"), `+${pctText(summary.printBoost)}`],
      ["1 $", info.code === "USD" ? "$1,00" : localRateText(usd, info.symbol)],
      [
        "1 €",
        localRateText(info.code === "EUR" ? 1 : usd * eurusd, info.symbol),
      ],
      [t("bank.printedTotal"), formatMoney(summary.printed)],
      [t("bank.reserveValue"), formatMoney(summary.reserveValue)],
      // 0.82.0 — madde 24: sıcak para (hazinede yatan fazla para) görünür.
      [
        t("bank.hoard"),
        t(summary.hoardInflation > 0 ? "bank.hoardOn" : "bank.hoardOff")
          .replace("{i}", pctText(summary.hoardInflation))
          .replace("{n}", String(summary.hoardDays))
          .replace("{l}", String(bank.HOARD_DAYS)),
        t("bank.hoardTitle").replace("{l}", String(bank.HOARD_DAYS)),
      ],
    ];
    // dt/dd çiftleri ızgarada sütun sütun dizilir (sarmalayıcı öğe yok).
    const html = cells
      .map(
        ([k, v, title]) =>
          `<dt>${escapeHtml(k)}</dt><dd${title ? ` title="${escapeHtml(title)}"` : ""}>${escapeHtml(v)}</dd>`,
      )
      .join("");
    const wrapped = `<dl>${html}</dl>`;
    if (stats.innerHTML !== wrapped) stats.innerHTML = wrapped;
  }

  // Para basma seçenekleri ülke parasıyla yazılır; önizleme etkiyi söyler.
  // 0.75.0 — Ö46: "Hepsi", "%50" ve "30 günlük gelir" yalnız rezerv
  // içindir; seçiliyken Bas kapalı, önizleme bunu söyler.
  const select = document.getElementById("bank-print-amount");
  if (select) {
    for (const option of select.options) {
      if (!bank.PRINT_STEPS.includes(Number(option.value))) continue;
      const label = formatMoney(price(Number(option.value)));
      if (option.textContent !== label) option.textContent = label;
    }
    const step = bank.PRINT_STEPS.includes(Number(select.value));
    // 0.98.0 — Ö22: ilk basıştan sonra onay bekleniyor.
    const confirming =
      step &&
      !state.ended &&
      typeof printConfirmFor === "function" &&
      printConfirmFor(select.value);
    const note = document.getElementById("bank-print-preview");
    if (note) {
      const preview = step
        ? bank.previewPrint(state, Number(select.value))
        : null;
      let text = preview
        ? t("bank.printPreview")
            .replace("{i}", pctText(preview.inflationRise))
            .replace("{d}", pctText(preview.depreciation * 100))
        : t("bank.printStepsOnly");
      if (confirming) text = `${text} ${t("bank.printAsk")}`;
      if (note.textContent !== text) note.textContent = text;
    }
    renderPrintOutlook(
      select.closest(".bank-print"),
      confirming ? bank.printOutlook?.(state, Number(select.value)) : null,
      t,
    );
    const button = document.getElementById("bank-print-button");
    if (button) {
      button.disabled = Boolean(state.ended) || !step;
      const label = t(confirming ? "bank.printConfirm" : "bank.printButton");
      if (button.textContent !== label) button.textContent = label;
    }
  }
  renderInterestRate(bank, t);
  const list = document.getElementById("bank-reserve-list");
  if (list) {
    const r = summary.reserves;
    const unit = data.currency.UNIT_USD ?? 1000;
    const gold = data.markets?.price?.(state, "gold") ?? 0;
    const lang = data.i18n.getLang?.() === "en" ? "en-US" : "tr-TR";
    const oz = r.gold.toLocaleString(lang, { maximumFractionDigits: 1 });
    const items = [
      [t("bank.gold"), `${oz} ${t("bank.oz")}`, (r.gold * gold) / unit],
      [
        t("bank.usd"),
        `$${Math.round(r.usd * unit).toLocaleString(lang)}`,
        r.usd,
      ],
      [
        t("bank.eur"),
        `€${Math.round(r.eur * unit).toLocaleString(lang)}`,
        r.eur * (data.markets?.price?.(state, "eurusd") ?? 1.08),
      ],
    ];
    // Tek satır: "Altın 12,3 ons (₺…) · Dolar $0 (₺0) · Euro €0 (₺0)".
    const text = items
      .map(([name, qty, value]) => `${name} ${qty} (${formatMoney(value)})`)
      .join(" · ");
    if (list.textContent !== text) list.textContent = text;
  }
}

// 0.82.0 — Ö21: faiz kararı. Seçenekler yalnız Ekonomi grubu açıkken
// kurulur (DOM bütçesi); önizleme seçilen faizin tam etkisini, gelir
// kaybını ve bekleme süresini yazar.
function renderInterestRate(bank, t) {
  const select = document.getElementById("bank-rate");
  if (!select || !bank?.previewRate) return;
  const current = bank.rateOf(state);
  const optionText = (n) =>
    n === 0 ? t("bank.rateBase") : t("bank.ratePoint").replace("{n}", n);
  if (select.options.length !== bank.RATE_MAX + 1) {
    select.replaceChildren(
      ...Array.from({ length: bank.RATE_MAX + 1 }, (_, n) => {
        const option = document.createElement("option");
        option.value = String(n);
        option.textContent = optionText(n);
        return option;
      }),
    );
    select.value = String(current);
  } else {
    for (const option of select.options) {
      const label = optionText(Number(option.value));
      if (option.textContent !== label) option.textContent = label;
    }
  }
  const p = bank.previewRate(state, Number(select.value));
  const decimal = (v) =>
    v.toLocaleString(
      globalThis.YeniUfuklarData.i18n.getLang?.() === "en" ? "en-US" : "tr-TR",
      { maximumFractionDigits: 1 },
    );
  const parts = [
    p.current === 0 && p.effectNow === 0
      ? t("bank.rateNowBase")
      : p.effectNow === 0
        ? t("bank.rateNowStart").replace("{r}", String(p.current))
        : t("bank.rateNow")
            .replace("{r}", String(p.current))
            .replace("{e}", decimal(p.effectNow)),
  ];
  if (p.changed)
    parts.push(
      t("bank.ratePreview")
        .replace("{r}", String(p.rate))
        .replace("{i}", decimal(p.inflation))
        .replace("{g}", String(Math.round(p.incomeShare * 100))),
    );
  if (p.wait > 0) parts.push(t("bank.rateWaitNote").replace("{n}", p.wait));
  const note = document.getElementById("bank-rate-preview");
  const text = parts.join(" ");
  if (note && note.textContent !== text) note.textContent = text;
  const button = document.getElementById("bank-rate-button");
  if (button)
    button.disabled = Boolean(state.ended) || !p.changed || p.wait > 0;
}

function renderGoods() {
  const body = document.getElementById("goods-body");
  if (!body || !state) return;
  if (!economyPanelsVisible()) {
    clearEconomyNode(body);
    clearEconomyNode(document.getElementById("goods-seller"));
    return;
  }
  const data = globalThis.YeniUfuklarData;
  const goods = data.goods;
  if (!goods) return;
  goods.ensure(state);
  const i18n = data.i18n;
  const lang = i18n.getLang?.() === "en" ? "en-US" : "tr-TR";
  const n1 = (v) =>
    Number.isFinite(v)
      ? v.toLocaleString(lang, { maximumFractionDigits: 1 })
      : "—";
  const rows = goods.snapshot(state);
  const sig = JSON.stringify([rows, i18n.getLang?.()]);
  if (body.dataset.signature !== sig) {
    body.dataset.signature = sig;
    body.innerHTML = rows
      .map((row) => {
        const days = Number.isFinite(row.days) ? Math.floor(row.days) : "∞";
        const low =
          row.shortageDays > 0 ||
          (Number.isFinite(row.days) && row.days < goods.TARGET_DAYS);
        const netText = `${row.net > 0 ? "+" : ""}${n1(row.net)}`;
        return `<tr class="${low ? "goods-low" : ""}"><th scope="row">${escapeHtml(row.icon)} ${escapeHtml(i18n.pick(row.name))}</th><td>${escapeHtml(`${n1(row.stock)} (${days} ${i18n.t("goods.days")})`)}</td><td class="${row.net < 0 ? "negative" : "positive"}">${escapeHtml(netText)}</td><td>${escapeHtml(formatMoney(row.price))}</td><td><label class="goods-auto-hit"><input type="checkbox" class="goods-auto" data-good="${escapeHtml(row.id)}" ${row.auto ? "checked" : ""} ${state.ended ? "disabled" : ""} aria-label="${escapeHtml(i18n.t("goods.autoAria").replace("{g}", i18n.pick(row.name)))}" /></label></td></tr>`;
      })
      .join("");
  }
  const goodSelect = document.getElementById("goods-good");
  if (goodSelect) {
    if (goodSelect.options.length !== goods.GOODS.length) {
      goodSelect.innerHTML = goods.GOODS.map(
        (g) =>
          `<option value="${escapeHtml(g.id)}">${escapeHtml(i18n.pick(g.name))}</option>`,
      ).join("");
    } else {
      for (const option of goodSelect.options) {
        const g = goods.goodById(option.value);
        const label = i18n.pick(g.name);
        if (option.textContent !== label) option.textContent = label;
      }
    }
  }
  const sellerSelect = document.getElementById("goods-seller");
  if (sellerSelect && goodSelect) {
    const offers = goods.sellers(state, goodSelect.value || goods.GOODS[0].id);
    const current = sellerSelect.value;
    const html = offers
      .map((offer) => {
        const name =
          offer.id === goods.WORLD
            ? i18n.t("goods.world")
            : `${countryById(offer.id)?.flag ?? ""} ${countryById(offer.id)?.shortName ?? offer.id}`;
        const qty = offer.qty === Infinity ? "∞" : n1(offer.qty);
        const detail =
          offer.qty > 0
            ? `${formatMoney(offer.price)} · ${qty}`
            : i18n.t(`goods.no.${offer.reason}`) ||
              i18n.t("goods.no.no-surplus");
        return `<option value="${escapeHtml(offer.id)}" ${offer.qty > 0 ? "" : "disabled"}>${escapeHtml(`${name} — ${detail}`)}</option>`;
      })
      .join("");
    if (sellerSelect.dataset.html !== html) {
      sellerSelect.dataset.html = html;
      sellerSelect.innerHTML = html;
      const keep = offers.find((o) => o.id === current && o.qty > 0);
      const first = offers.find((o) => o.qty > 0);
      sellerSelect.value = (keep ?? first ?? offers[offers.length - 1]).id;
    }
  }
  // 0.85.0 — madde 82: miktar seçici seçilen satıcının fiyatıyla kaç
  // para tuttuğunu yazar ("10 · ₺1,2 milyar"); yeni düğüm eklemez.
  const qtySelect = document.getElementById("goods-qty");
  if (qtySelect && sellerSelect && goodSelect) {
    const offer = goods
      .sellers(state, goodSelect.value || goods.GOODS[0].id)
      .find((o) => o.id === sellerSelect.value);
    const unit =
      offer && offer.qty > 0
        ? offer.price * (Number(data.centralBank?.importFactor?.(state)) || 1)
        : 0;
    for (const option of qtySelect.options) {
      const q = Number(option.value) || 0;
      const label = unit > 0 ? `${q} · ${formatMoney(q * unit)}` : String(q);
      if (option.textContent !== label) option.textContent = label;
    }
  }
  for (const id of ["goods-buy", "goods-sell"]) {
    const button = document.getElementById(id);
    if (button) button.disabled = Boolean(state.ended);
  }
}

function renderMarkets() {
  const list = document.getElementById("market-list");
  if (!list || !state) return;
  if (!economyPanelsVisible()) return clearEconomyNode(list);
  const data = globalThis.YeniUfuklarData;
  const markets = data.markets;
  if (!markets) return;
  markets.ensure(state);
  const t = (key) => data.i18n.t(key);
  const lang = data.i18n.getLang?.() === "en" ? "en-US" : "tr-TR";
  const fmt = (v, d) =>
    v.toLocaleString(lang, {
      minimumFractionDigits: d,
      maximumFractionDigits: d,
    });
  const rows = [
    [
      "gold",
      t("mkt.gold"),
      `$${fmt(markets.price(state, "gold"), 0)} / ${t("bank.oz")}`,
    ],
    [
      "silver",
      t("mkt.silver"),
      `$${fmt(markets.price(state, "silver"), 2)} / ${t("bank.oz")}`,
    ],
    ["usdIndex", t("mkt.usdIndex"), fmt(markets.price(state, "usdIndex"), 1)],
    ["eurusd", t("mkt.eurusd"), fmt(markets.price(state, "eurusd"), 4)],
  ];
  const html = rows
    .map(([id, name, value]) => {
      const day = markets.dayChange(state, id);
      const month = markets.monthChange(state, id);
      const tone = day > 0.0005 ? "positive" : day < -0.0005 ? "negative" : "";
      return `<div class="market-row"><span class="market-name">${escapeHtml(name)}</span><strong>${escapeHtml(value)}</strong><span class="market-change ${tone}" title="${escapeHtml(t("mkt.day"))}">${escapeHtml(`${signedPct(day)} · ${t("mkt.month")} ${signedPct(month)}`)}</span></div>`;
    })
    .join("");
  // 0.75.0 — Ö55: son şokun nedeni (salt okunur; rezerv kararına bağlar).
  const shockText = marketShockText(state);
  const full = shockText
    ? `${html}<p class="market-shock">${escapeHtml(shockText)}</p>`
    : html;
  if (list.innerHTML !== full) list.innerHTML = full;
}

// "Son şok (gün 412): altın +%4,0 · Savaş: Türkiye–Almanya"
function marketShockText(game) {
  const data = globalThis.YeniUfuklarData;
  const shock = game?.markets?.lastShock;
  if (!shock || !Number.isFinite(shock.gold)) return "";
  const t = data.i18n.t;
  const names = Array.isArray(shock.names)
    ? shock.names.map((n) => data.i18n.pick(n))
    : (shock.countries ?? []).map(
        (c) => data.news?.countryNameOf?.(game, c) ?? c,
      );
  const unique = [...new Set(names.filter(Boolean))].slice(0, 2);
  const kind = t(`mkt.kind.${shock.kind}`);
  const reason = unique.length ? `${kind}: ${unique.join("–")}` : kind;
  return t("mkt.lastShock")
    .replace("{d}", String(shock.day))
    .replace("{g}", signedPct(shock.gold))
    .replace("{r}", reason);
}

// 2. aşama — takvim, mevsim, rüzgar ve risk kartı. Gün değişmedikçe
// yeniden çizilmez.
const SEASON_RISK_KEYS = [
  "",
  "season.risk1",
  "season.risk2",
  "season.risk3",
  "season.risk4",
];
function renderSeasons() {
  const seasons = globalThis.YeniUfuklarData.seasons;
  if (!seasons || !state) return;
  const i18n = globalThis.YeniUfuklarData.i18n;
  const t = i18n.t;
  const lang = i18n.getLang?.() === "en" ? "en" : "tr";
  const snap = seasons.snapshot(state);
  if (!snap) return;
  const dateEl = document.getElementById("calendar-date");
  if (dateEl) dateEl.textContent = snap.short;
  const panel = document.getElementById("season-panel");
  if (!panel) return;
  const sig = [state.day, lang, state.countryId, snap.wind?.id].join("|");
  if (panel.dataset.signature === sig) return;
  panel.dataset.signature = sig;
  const seasonName = seasons.pick(snap.season.name, lang);
  document.getElementById("season-label").textContent =
    `${t("season.label")} · ${seasonName.toLocaleUpperCase(lang === "en" ? "en" : "tr")}`;
  document.getElementById("season-title").textContent = snap.date;
  document.getElementById("season-icon").textContent = snap.season.icon;
  const wind = snap.wind;
  document.getElementById("season-wind").textContent = wind
    ? `${t("season.wind")}: ${seasons.pick(wind.name, lang)} (${seasons.pick(wind.dir, lang)}). ${seasons.pick(wind.effect, lang)}`
    : "";
  const rows = snap.risks.map((r) => [
    seasons.labelOf(state.countryId, r.type, lang),
    t(SEASON_RISK_KEYS[r.level] || "season.risk1"),
    `season-risk--${r.level}`,
  ]);
  rows.push([
    t("season.dryDays"),
    snap.rain ? t("season.rainToday") : String(snap.dryDays),
    "",
  ]);
  document.getElementById("season-risks").innerHTML = rows
    .map(
      ([k, v, cls]) =>
        `<dt>${escapeHtml(k)}</dt><dd${cls ? ` class="${cls}"` : ""}>${escapeHtml(v)}</dd>`,
    )
    .join("");
}

// 3. aşama — maden haritası (iki SVG yolu) ve maden paneli. Panel yalnız
// Harita grubu açıkken çizilir.
function renderMines() {
  const data = globalThis.YeniUfuklarData;
  const mines = data.mines;
  if (!mines || !state) return;
  mines.ensure(state);
  const i18n = data.i18n;
  const t = i18n.t;
  const lang = i18n.getLang?.() === "en" ? "en" : "tr";
  const snap = mines.snapshot(state);
  const dotSig = [
    state.countryId,
    snap.sites.map((s) => s.status[0]).join(""),
  ].join("|");
  const dots = document.getElementById("mine-dots");
  if (dots && dots.dataset.signature !== dotSig) {
    dots.dataset.signature = dotSig;
    dots.setAttribute(
      "d",
      mines.dotsPath(state, (s) => s !== "open"),
    );
    document.getElementById("mine-dots-open")?.setAttribute(
      "d",
      mines.dotsPath(state, (s) => s === "open"),
    );
  }
  const body = document.getElementById("mines-body");
  if (!body) return;
  if (typeof activeSideTab === "string" && activeSideTab !== "harita") {
    clearEconomyNode(body);
    clearEconomyNode(document.getElementById("mine-site"));
    clearEconomyNode(document.getElementById("mine-tier"));
    return;
  }
  const tierSel = document.getElementById("mine-tier");
  const siteSel = document.getElementById("mine-site");
  const chosenTier = tierSel?.value || "kesif";
  const chance =
    snap.chances.find((c) => c.id === chosenTier) ?? snap.chances[0];
  document.getElementById("mines-chance").textContent = formatPercent(
    Math.round(chance.chance * 100),
  );
  document
    .getElementById("mines-chance")
    .setAttribute(
      "title",
      t("mines.chanceTitle").replace(
        "{c}",
        formatPercent(Math.round(chance.chance * 100)),
      ),
    );
  const drill = snap.drill;
  const status = document.getElementById("mines-status");
  if (drill) {
    const site = snap.sites.find((s) => s.id === drill.siteId);
    const total = Math.max(1, drill.endDay - drill.startDay);
    const done = Math.min(total, Math.max(0, state.day - drill.startDay));
    status.textContent = t("mines.drilling")
      .replace("{p}", site?.place ?? "")
      .replace("{m}", i18n.pick(mines.MINERALS[site?.mineral]?.name ?? ""))
      .replace("{a}", String(done))
      .replace("{b}", String(total));
  } else {
    status.textContent = t("mines.next")
      .replace("{c}", formatPercent(Math.round(snap.chances[0].chance * 100)))
      .replace("{n}", String(snap.streak));
  }
  // Rakip ülkelerin açık madenleri (rekabet: aynı madenden çok işletme
  // geliri düşürür).
  const rivalText = snap.rivals
    .filter((r) => r.open > 0)
    .map((r) => `${r.name} ${r.open}`)
    .join(", ");
  if (rivalText)
    status.textContent += ` ${t("mines.rivals").replace("{r}", rivalText)}`;
  const sig = [
    state.day,
    lang,
    state.countryId,
    snap.sites
      .map(
        (s) =>
          `${s.status}${s.stopped}${s.leftPct}${s.upgraded ? "u" : ""}${s.deep ? "d" : ""}${s.canDeep ? "c" : ""}`,
      )
      .join(","),
    drill?.siteId ?? "",
    Math.round(state.money / 10),
    minesShowAll ? 1 : 0,
  ].join("|");
  if (body.dataset.signature === sig) return;
  body.dataset.signature = sig;
  const statusText = (s) => {
    if (s.drilling) return t("mines.st.drilling");
    if (s.status === "depleted") return t("mines.st.depleted");
    if (s.status === "open") {
      if (s.stopped > 0)
        return t("mines.st.stopped").replace("{d}", String(s.stopped));
      return (
        t("mines.st.open")
          .replace("{m}", formatMoney(s.daily, { signed: true }))
          .replace("{l}", String(s.leftPct)) +
        (s.upgraded ? t("mines.st.upgraded") : "") +
        (s.deep ? t("mines.st.deep") : "")
      );
    }
    return s.attempts > 0
      ? t("mines.st.tried").replace("{n}", String(s.attempts))
      : t("mines.st.unknown");
  };
  const lifeText = (s) => {
    if (s.status === "depleted") return "—";
    if (s.status === "open")
      return t("mines.life.left").replace("{d}", formatNumber(s.daysLeft));
    return t("mines.life.expected").replace("{d}", formatNumber(s.life));
  };
  // 0.25.0 — sadeleştirme: tablo yalnız bilinen yatakları (açık, tükenmiş,
  // denenmiş, sondajda) ve birkaç keşfedilmemişi gösterir; gerisi tek
  // satırlık "daha göster" düğmesinin arkasında. Türkiye'de 28 satırın
  // neredeyse tamamı "Keşfedilmedi" yazıyordu.
  const known = (s) => s.status !== "unknown" || s.attempts > 0 || s.drilling;
  const MINES_PREVIEW = 6;
  let shown = snap.sites;
  let hiddenCount = 0;
  if (!minesShowAll) {
    let spare = Math.max(0, MINES_PREVIEW - snap.sites.filter(known).length);
    shown = snap.sites.filter((s) => {
      if (known(s)) return true;
      if (spare > 0) {
        spare -= 1;
        return true;
      }
      return false;
    });
    hiddenCount = snap.sites.length - shown.length;
  }
  const moreRow =
    hiddenCount > 0
      ? `<tr class="mines-more-row"><td colspan="4"><button type="button" class="ghost-button" data-mines-more="1">${escapeHtml(t("mines.showMore").replace("{n}", String(hiddenCount)))}</button></td></tr>`
      : minesShowAll
        ? `<tr class="mines-more-row"><td colspan="4"><button type="button" class="ghost-button" data-mines-more="0">${escapeHtml(t("mines.showLess"))}</button></td></tr>`
        : "";
  body.innerHTML =
    shown
      .map((s) => {
        const mineral = mines.MINERALS[s.mineral];
        const cls =
          s.status === "open"
            ? ' class="mine-open"'
            : s.status === "depleted"
              ? ' class="mine-depleted"'
              : "";
        // 0.85.0 — madde 91: üçüncü sütun madenin ömrü (gün); USGS
        // rezervi ipucunda. Eskiden "333 milyon t" yazan bor madeni bir yıl
        // içinde bitiyordu.
        const reserve = mines.formatTonnes(s.reserve, lang);
        const tip =
          reserve !== "—"
            ? ` title="${escapeHtml(t("mines.reserveTitle").replace("{r}", reserve))}"`
            : "";
        // 0.97.0 — Ö47: işletmedeki madende verim, Uzay çağında biten
        // yatakta derin yatak düğmesi (yalnız gerektiğinde: oyun başında yok).
        const act =
          s.canUpgrade && !state.ended
            ? ` <button type="button" class="ghost-button mine-act" data-mine-upgrade="${escapeHtml(s.id)}" ${state.money < s.upgradeCost ? "disabled" : ""} title="${escapeHtml(t("mines.upgradeTip").replace("{d}", formatNumber(s.daysLeft)).replace("{d0}", String(mines.UPGRADE.costDays)))}">${escapeHtml(t("mines.upgradeBtn").replace("{m}", formatMoney(s.upgradeCost)))}</button>`
            : s.canDeep && !state.ended
              ? ` <button type="button" class="ghost-button mine-act" data-mine-deep="${escapeHtml(s.id)}" ${state.money < s.deepCost ? "disabled" : ""} title="${escapeHtml(t("mines.deepTip").replace("{d}", formatNumber(s.deepLife)))}">${escapeHtml(t("mines.deepBtn").replace("{m}", formatMoney(s.deepCost)))}</button>`
              : "";
        return `<tr${cls}><th scope="row">${escapeHtml(i18n.placeName(s.place))}</th><td>${mineral.icon} ${escapeHtml(i18n.pick(mineral.name))}</td><td${tip}>${escapeHtml(lifeText(s))}</td><td>${escapeHtml(statusText(s))}${act}</td></tr>`;
      })
      .join("") + moreRow;
  // Sondaj seçimi: yalnız keşfedilmemiş yataklar.
  const options = snap.sites.filter((s) => s.status === "unknown");
  const prevSite = siteSel.value;
  // 0.85.0 — madde 91: yatak kalmayınca seçici boş ve 22 px kalıyor,
  // düğme açık kalıp "Bu yatakta sondaj yapılamaz" diyordu. Artık seçici
  // tek satırla nedenini yazar, seçiciler ve düğme kapanır.
  siteSel.innerHTML = options.length
    ? options
        .map(
          (s) =>
            `<option value="${escapeHtml(s.id)}">${escapeHtml(i18n.placeName(s.place))} · ${escapeHtml(i18n.pick(mines.MINERALS[s.mineral].name))}</option>`,
        )
        .join("")
    : `<option value="">${escapeHtml(t("mines.noneLeft"))}</option>`;
  siteSel.disabled = !options.length;
  if (options.some((s) => s.id === prevSite)) siteSel.value = prevSite;
  tierSel.innerHTML = snap.chances
    .map(
      (c) =>
        `<option value="${c.id}">${escapeHtml(i18n.pick(c.name))} · ${escapeHtml(formatMoney(c.cost))} · ${c.days} ${escapeHtml(t("mines.days"))} · ${escapeHtml(formatPercent(Math.round(c.chance * 100)))}</option>`,
    )
    .join("");
  tierSel.value = chosenTier;
  tierSel.disabled = !options.length;
  const btn = document.getElementById("mine-drill");
  if (btn) {
    btn.disabled = Boolean(drill) || !options.length || state.ended;
    btn.title = options.length ? "" : t("mines.noneLeft");
  }
}

// 0.69.0 — B18: istikrar defteri. Özet satırı her çizimde, döküm yalnız
// açıkken yazılır (kapalıyken sayfaya düğüm eklemez).
function ledgerTotals() {
  const days = Number(state?.day) || 1;
  const totals = {};
  for (const entry of state?.stabilityLedger ?? []) {
    if (!entry || entry.day <= days - 30) continue;
    for (const [k, v] of Object.entries(entry.by ?? {}))
      totals[k] = (totals[k] || 0) + v;
  }
  return totals;
}
function renderStabilityLedger() {
  const box = document.getElementById("stability-ledger");
  const sum = document.getElementById("stability-ledger-sum");
  if (!box || !sum || !state) return;
  const i18n = globalThis.YeniUfuklarData.i18n;
  const totals = ledgerTotals();
  const fmt = (v) =>
    `${v >= 0 ? "+" : "−"}${Math.abs(v).toLocaleString(tl("tr-TR", "en-US"), { maximumFractionDigits: 1 })}`;
  let plus = 0;
  let minus = 0;
  for (const v of Object.values(totals)) {
    if (v > 0) plus += v;
    else minus += v;
  }
  sum.textContent = i18n
    .t("ledger.sum")
    .replace("{p}", fmt(plus))
    .replace("{m}", fmt(minus));
  // Döküm özetten sonra tek düğüm olarak durur; kapalıyken kaldırılır.
  box.querySelector(".ledger-body")?.remove();
  if (!box.open) return;
  const rows = Object.entries(totals)
    .filter(([, v]) => Math.abs(v) >= 0.05)
    .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))
    .slice(0, 8);
  // 0.81.0 — Ö26: istikrar 40'ın altındayken biriken enflasyon primi
  // (madde 23) istikrar puanı değil; ayrı bir satırda puan olarak yazılır.
  const premium =
    globalThis.YeniUfuklarData.worldEcon?.unrestInflation?.(state) ?? 0;
  const premiumRow =
    premium >= 0.1
      ? `<li class="is-minus ledger-extra"><span>${escapeHtml(i18n.t("ledger.unrestInflation"))}</span><b>${escapeHtml(
          i18n.t("ledger.unrestInflationValue").replace(
            "{n}",
            premium.toLocaleString(tl("tr-TR", "en-US"), {
              maximumFractionDigits: 1,
            }),
          ),
        )}</b></li>`
      : "";
  const items = rows
    .map(
      ([k, v]) =>
        `<li class="${v < 0 ? "is-minus" : "is-plus"}"><span>${escapeHtml(i18n.t(`ledger.${k}`))}</span><b>${escapeHtml(fmt(v))}</b></li>`,
    )
    .join("");
  sum.insertAdjacentHTML(
    "afterend",
    rows.length || premiumRow
      ? `<ul class="ledger-list ledger-body">${items}${premiumRow}</ul>`
      : `<small class="ledger-body">${escapeHtml(i18n.t("ledger.empty"))}</small>`,
  );
}
document
  .getElementById("stability-ledger")
  ?.addEventListener("toggle", () => renderStabilityLedger());

// 0.70.0 — B9: ilişki kartında neden satırı. Son 30 günün toplamı ve en
// büyük üç kaynağı; büyükelçinin ve gerginliğin kalan günü bayrakta.
function relationWhy(countryId) {
  const day = Number(state?.day) || 1;
  const totals = {};
  for (const entry of state?.relationLedger ?? []) {
    if (!entry || entry.day <= day - 30) continue;
    for (const [k, v] of Object.entries(entry.by?.[countryId] ?? {}))
      totals[k] = (totals[k] || 0) + v;
  }
  // Küçük sürüklenme gürültüsü yazılmaz; en az 1 puanlık kaynak gerekir.
  const rows = Object.entries(totals).filter(([, v]) => Math.abs(v) >= 1);
  if (!rows.length) return "";
  const i18n = globalThis.YeniUfuklarData.i18n;
  // 0.88.0 — madde 48: toplam bütün kaynakların gerçek net değişimi
  // (eskiden yalnız gösterilen satırlardan) ve yuvarlanınca 0 olan değer
  // "−0" değil "0" yazılır. Kaynak adı diplomasiye özel (relLedger.*);
  // eski kayıttaki kaba etiket istikrar defterinin adıyla kalır.
  const fmt = (v) => {
    const n = Math.round(Math.abs(v));
    return n === 0 ? "0" : `${v >= 0 ? "+" : "−"}${n}`;
  };
  const label = (k) => {
    const key = `relLedger.${k}`;
    const text = i18n.t(key);
    return text === key ? i18n.t(`ledger.${k}`) : text;
  };
  const total = Object.values(totals).reduce((a, v) => a + v, 0);
  const top = rows
    .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))
    .slice(0, 3)
    .map(([k, v]) => `${label(k)} ${fmt(v)}`)
    .join(", ");
  return tl(
    `Son 30 gün ${fmt(total)}: ${top}`,
    `Last 30 days ${fmt(total)}: ${top}`,
  );
}
function embassyFlag(relation) {
  const t = (key) => globalThis.YeniUfuklarData.i18n.t(key);
  const left = Number.isFinite(relation.embassyDay)
    ? 90 - (state.day - relation.embassyDay)
    : 0;
  return left > 0
    ? `${t("dip.flagEmbassy")} ${tl(`${left} gün`, `${left} days`)}`
    : t("dip.flagEmbassy");
}
function trustFlag(relation) {
  const dip = globalThis.YeniUfuklarData.diplomacy;
  const n = Math.round(dip?.trustOf?.(relation) ?? 70);
  const low = n < (dip?.TRUST?.LOW ?? 30);
  return `${low ? "⚠ " : ""}${globalThis.YeniUfuklarData.i18n
    .t("dip.flagTrust")
    .replace("{n}", String(n))}`;
}
function tenseFlag(relation) {
  const left = Number.isFinite(relation.tenseUntil)
    ? relation.tenseUntil - state.day
    : 0;
  // 0.88.0 — madde 48: seviye rozetindeki "Gergin" ile karışmasın.
  return left > 0 ? tl(`Gerginlik ${left} gün`, `Tension ${left} days`) : null;
}

// 0.72.0 — B17: ekonomi hedeflerinde ilerleme parayla ve enflasyon hedefiyle
// yazılır.
// 0.76.0 — Ö28: ekonomi hedefini seçmeden önce bu ülke için hedef sayısı.
function goalPreviewText(p) {
  if (!p) return "";
  const pct = (x) =>
    formatPercent(
      globalThis.YeniUfuklarData.i18n.getLang?.() === "en"
        ? String(x)
        : x.toLocaleString("tr-TR"),
    );
  if (p.id === "fiyat") {
    const base = tl(
      `Bu ülkede hedefin: enflasyon ${pct(p.target)} altı. Bugün ${pct(p.now)}, ülkenin yapısal tabanı ${pct(p.floor)}.`,
      `Your target in this country: inflation below ${pct(p.target)}. Today ${pct(p.now)}, the country's structural floor ${pct(p.floor)}.`,
    );
    // 0.0.0-a26 — Y7: kemer sıkmayla ulaşılır mı?
    if (!Number.isFinite(p.austerity)) return base;
    const fix = globalThis.YeniUfuklarData.i18n.fixSuffixes ?? ((x) => x);
    return `${base} ${fix(
      p.reachable
        ? tl(
            `Kemer sıkmayla enflasyon ~${pct(p.austerity)}'e iner: hedefe ulaşılır.`,
            `Austerity brings inflation to ~${pct(p.austerity)}: the target is reachable.`,
          )
        : tl(
            `Kemer sıkma enflasyonu ancak ~${pct(p.austerity)}'e indirir: yalnız onunla ulaşılamaz, faizi de yükselt.`,
            `Austerity only brings inflation to ~${pct(p.austerity)}: it cannot reach the target alone; raise the interest rate too.`,
          ),
    )}`;
  }
  if (p.id === "akilli") {
    const t = globalThis.YeniUfuklarData.i18n.t;
    return p.lockedDays > 0
      ? t("goal.eraPreview").replace("{n}", String(p.lockedDays))
      : goalPartsText(p.parts);
  }
  if (p.id === "buyume")
    return p.lockedDays > 0
      ? tl(
          // 0.95.0 — kartta hedef metni 180. gün kuralını zaten yazıyor.
          `Seçmek için 180. güne ${p.lockedDays} gün kaldı. Yapısal gelir bugün ${formatMoney(p.now)}.`,
          `${p.lockedDays} days left until day 180, when you can choose it. Structural income today ${formatMoney(p.now)}.`,
        )
      : tl(
          `Bu ülkede hedefin: yapısal gelir ${formatMoney(p.target)}. Bugün ${formatMoney(p.now)}.`,
          `Your target in this country: structural income ${formatMoney(p.target)}. Today ${formatMoney(p.now)}.`,
        );
  return "";
}

// 0.94.0 — Ö27: "Akıllı ülke" hedefinin parçaları tek satırda.
function goalPartsText(parts) {
  if (!parts) return "";
  const t = globalThis.YeniUfuklarData.i18n.t;
  return ["research", "mega", "factory"]
    .filter((k) => Array.isArray(parts[k]))
    .map((k) => `${t(`goal.part.${k}`)} ${parts[k][0]}/${parts[k][1]}`)
    .join(" · ");
}

function goalProgressText(v) {
  const p = v.progress;
  const now = p.money ? formatMoney(p.now) : p.now;
  const of = p.money ? formatMoney(p.of) : p.of;
  const extra =
    v.goal.id === "fiyat" && Number.isFinite(v.target)
      ? tl(
          ` · hedef: enflasyon ${formatPercent(v.target.toLocaleString("tr-TR"))} altı, şu an ${formatPercent((Math.round((globalThis.YeniUfuklarData.currency?.inflationOf?.(state) ?? 0) * 10) / 10).toLocaleString("tr-TR"))}`,
          ` · target: inflation below ${formatPercent(v.target)}, now ${formatPercent(Math.round((globalThis.YeniUfuklarData.currency?.inflationOf?.(state) ?? 0) * 10) / 10)}`,
        )
      : v.goal.id === "baris" && Number.isFinite(v.deedsOf)
        ? tl(
            ` · yardım ya da arabuluculuk: ${Math.min(v.deeds, v.deedsOf)}/${v.deedsOf}`,
            ` · help or mediation: ${Math.min(v.deeds, v.deedsOf)}/${v.deedsOf}`,
          )
        : "";
  if (p.parts) {
    const text = goalPartsText(p.parts);
    return tl(
      `İlerleme: ${text} · ${v.daysLeft} gün kaldı`,
      `Progress: ${text} · ${v.daysLeft} days left`,
    );
  }
  return tl(
    `İlerleme: ${now}/${of}${extra} · ${v.daysLeft} gün kaldı`,
    `Progress: ${now}/${of}${extra} · ${v.daysLeft} days left`,
  );
}
