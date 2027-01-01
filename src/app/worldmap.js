"use strict";

// FAZ C1 — Gerçek dünya haritası:167 ülkenin Mercator sınırları, yakınlaştırma
// ve sürükleme, ülkeye tıklayıp bilgi panelini açma.
// Veri: YeniUfuklarData.world (tools/build-world.mjs ile üretilir).
//
// Erişim: globalThis.YeniUfuklarData.worldMap

(function (global) {
  const data = global.YeniUfuklarData || (global.YeniUfuklarData = {});
  const SVG_NS = "http://www.w3.org/2000/svg";
  const W = 1000;
  const H = 520;
  const LAT_MAX = 83;
  const MIN_K = 1;
  const MAX_K = 6;

  const els = {
    canvas: null,
    zoomable: null,
    group: null,
    card: null,
    coords: null,
  };
  const view = { k: 1, tx: 0, ty: 0 };
  const powerTiers = new Map();
  let built = false;
  let selectedIso = null;
  let autoShow = true;
  let drag = null;
  const warSet = new Set();
  const occupiedSet = new Set();

  // İngilizce dil adı → Türkçe (mledoze yalnız İngilizce sunar)
  const LANG_TR = {
    English: "İngilizce",
    French: "Fransızca",
    Spanish: "İspanyolca",
    Arabic: "Arapça",
    Russian: "Rusça",
    Portuguese: "Portekizce",
    Swahili: "Sawahili",
    Tswana: "Tsvana",
    German: "Almanca",
    Guaraní: "Guarani",
    Dutch: "Felemenkçe",
    Tamil: "Tamilce",
    Chinese: "Çince",
    Kikongo: "Kikongo",
    Lingala: "Lingala",
    Turkish: "Türkçe",
    Afrikaans: "Afrikanca",
    Swazi: "Sisvati",
    Tsonga: "Tsonga",
    Venda: "Venda",
    Xhosa: "Kosaca",
    Italian: "İtalyanca",
    Korean: "Korece",
    Turkmen: "Türkmence",
    Berber: "Berberice",
    Malay: "Malayca",
    Aymara: "Aymerice",
    Quechua: "Keçuva",
    Chewa: "Çeva",
    Sotho: "Sesotho",
    Slovak: "Slovakça",
    Swedish: "İsveççe",
    Greek: "Yunanca",
    Serbian: "Sırpça",
    Croatian: "Hırvatça",
    Hindi: "Hintçe",
    Indonesian: "Endonezce",
    Urdu: "Urduca",
    Bengali: "Bengalce",
    Amharic: "Amharca",
    Japanese: "Japonca",
    Filipino: "Filipince",
    Vietnamese: "Vietnamca",
    "Persian (Farsi)": "Farsça",
    Thai: "Tayca",
    Ukrainian: "Ukraynaca",
    Uzbek: "Özbekçe",
    Polish: "Lehçe",
    Nepali: "Nepalce",
    Sinhala: "Sinhala",
    Kazakh: "Kazakça",
    Somali: "Somalice",
    Romanian: "Romence",
    Khmer: "Khmerce",
    Czech: "Çekçe",
    Tajik: "Tacikçe",
    Azerbaijani: "Azerice",
    Hebrew: "İbranice",
    Hungarian: "Macarca",
    Belarusian: "Belarusça",
    Lao: "Laoca",
    Kyrgyz: "Kırgızca",
    Bulgarian: "Bulgarca",
    Danish: "Danca",
    Finnish: "Fince",
    Georgian: "Gürcüce",
    Tigrinya: "Tigrinya",
    Mongolian: "Moğolca",
    Bosnian: "Boşnakça",
    Armenian: "Ermenice",
    Lithuanian: "Litvanca",
    Albanian: "Arnavutça",
    Slovene: "Slovence",
    Latvian: "Letonça",
    Macedonian: "Makedonca",
    Estonian: "Estonca",
    Icelandic: "İzlandaca",
    "Norwegian Bokmål": "Norveççe (Bokmål)",
    "Norwegian Nynorsk": "Norveççe (Nynorsk)",
    Sami: "Sami",
    Māori: "Maorice",
    Irish: "İrlandaca",
    Welsh: "Gallerce",
    Basque: "Baskça",
    Catalan: "Katalanca",
    Galician: "Galiçyaca",
    Latin: "Latince",
    Esperanto: "Esperanto",
    "Haitian Creole": "Haiti Kreyolu",
    Javanese: "Cava",
    Sundanese: "Sunda",
    Tagalog: "Tagalog",
    Cebuano: "Cebuano",
    Malagasy: "Malgaşça",
    Maltese: "Maltaca",
    "Northern Sotho": "Kuzey Sotho",
    "Southern Sotho": "Güney Sotho",
    "Southern Ndebele": "Güney Ndebele",
    "Northern Ndebele": "Kuzey Ndebele",
    Shona: "Shona",
    Ndonga: "Ndonga",
    Lozi: "Lozi",
    Herero: "Herero",
    Khoekhoe: "Khoekhoe",
    Kwangali: "Kwangali",
    Kinyarwanda: "Kinyarwanda",
    Kirundi: "Kirundi",
    Sango: "Sango",
    "Upper Guinea Creole": "Yukarı Gine Kreyolu",
    Hassaniya: "Hassaniya",
    Aramaic: "Aramice",
    Sorani: "Sorani",
    Dari: "Dari",
    Pashto: "Peştuce",
    Tshiluba: "Tshiluba",
    Tonga: "Tonga",
    "Zimbabwean Sign Language": "Zimbabve İşaret Dili",
    "New Zealand Sign Language": "Yeni Zelanda İşaret Dili",
    "Fiji Hindi": "Fiji Hintçesi",
    Fijian: "Fijice",
    Dzongkha: "Dzongkha",
    Tetum: "Tetum",
    "Hiri Motu": "Hiri Motu",
    "Tok Pisin": "Tok Pisin",
    Moldavian: "Moldovaca",
    "Austro-Bavarian German": "Bavyera Almancası",
    "Swiss German": "İsviçre Almancası",
    Romansh: "Romanşça",
    "Jamaican Patois": "Jamaika Patoisi",
    "Belizean Creole": "Belize Kreyolu",
    Chibarwe: "Chibarwe",
    Kalanga: "Kalanga",
    Khoisan: "Khoisan",
    Ndau: "Ndau",
  };

  // Bölge adları → Türkçe
  const REGION_TR = {
    Asia: "Asya",
    Americas: "Amerika",
    Africa: "Afrika",
    Europe: "Avrupa",
    Oceania: "Okyanusya",
    Antarctic: "Antarktika",
    "Southern Asia": "Güney Asya",
    "Eastern Asia": "Doğu Asya",
    "North America": "Kuzey Amerika",
    "South America": "Güney Amerika",
    "South-Eastern Asia": "Güneydoğu Asya",
    "Western Africa": "Batı Afrika",
    "Eastern Europe": "Doğu Avrupa",
    "Eastern Africa": "Doğu Afrika",
    "Northern Africa": "Kuzey Afrika",
    "Middle Africa": "Orta Afrika",
    "Western Asia": "Batı Asya",
    "Western Europe": "Batı Avrupa",
    "Northern Europe": "Kuzey Avrupa",
    "Southern Africa": "Güney Afrika",
    "Southern Europe": "Güney Avrupa",
    "Central Asia": "Orta Asya",
    "Central Europe": "Orta Avrupa",
    "Australia and New Zealand": "Avustralya ve Yeni Zelanda",
    "Southeast Europe": "Güneydoğu Avrupa",
    "Central America": "Orta Amerika",
    Caribbean: "Karayipler",
    Melanesia: "Melanezya",
  };

  function isTr() {
    try {
      return data.i18n?.getLang?.() === "tr";
    } catch {
      return true;
    }
  }

  function countryLabel(country) {
    return isTr() ? country.nameTR || country.name : country.name;
  }

  // Oynanabilir ülkelerde başkent oyunun kendi verisinden (Türkçe: "Yeni
  // Delhi"); diğerlerinde dünya verisinden.
  function capitalLabel(country) {
    if (!isTr()) return country.capital;
    const own = (data.countries ?? []).find(
      (c) => playerIsoFor(c.id) === country.id,
    );
    return own?.capital || country.capital;
  }

  function regionLabel(country) {
    const raw = country.subregion || country.region || "";
    if (!isTr()) return raw;
    return REGION_TR[raw] || REGION_TR[country.region] || raw;
  }

  function languageLabel(list) {
    const names = Array.isArray(list) ? list : [];
    if (!isTr()) return names.join(", ");
    return names.map((n) => LANG_TR[n] || n).join(", ");
  }

  function t(key) {
    try {
      const api = data.i18n;
      if (api && typeof api.t === "function") return api.t(key);
    } catch {
      /* i18n yoksa anahtarın kendisi */
    }
    return key;
  }

  function worldData() {
    return data.world;
  }

  function countryByIso(iso) {
    const list = worldData()?.COUNTRIES;
    if (!Array.isArray(list) || !iso) return null;
    return list.find((c) => c.id === iso) ?? null;
  }

  function cacheEls() {
    els.canvas = document.getElementById("map-canvas");
    els.zoomable = document.getElementById("map-zoomable");
    els.group = document.getElementById("world-countries");
    els.card = document.getElementById("map-country-card");
    els.coords = document.getElementById("map-coordinates");
  }

  // --- Biçimlendirme -------------------------------------------------------
  function round1(v) {
    return Number.isFinite(v) ? Math.round(v * 10) / 10 : 0;
  }

  // Yüzde istatistikleri her zaman bir ondalık gösterir: "+1.0%", "%3.2".
  // round1 Number döndürdüğü için1.0 → "1" olurdu (tutarsız biçim).
  function pct1(v) {
    const n = Number.isFinite(v) ? Math.round(v * 10) / 10 : 0;
    // 0.25.0 — oyunun geri kalanı gibi Türkçede virgüllü ondalık.
    const locale = data.i18n?.getLang?.() === "en" ? "en-US" : "tr-TR";
    return n.toLocaleString(locale, {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    });
  }

  // 0.95.0 — yüzde işareti dile göre: TR "%3,2", EN "3.2%".
  function pctSign(text) {
    return isTr() ? `%${text}` : `${text}%`;
  }

  function int(v) {
    if (!Number.isFinite(v)) return "—";
    try {
      return new Intl.NumberFormat(
        data.i18n?.getLang?.() === "en" ? "en-US" : "tr-TR",
        { maximumFractionDigits: 0 },
      ).format(v);
    } catch {
      return String(Math.round(v));
    }
  }

  function money(v) {
    if (!Number.isFinite(v)) return "—";
    // 0.25.0 — oyuncunun parasıyla (güncel kur); oyun yoksa dolar.
    const fx = data.currency?.formatUsd;
    if (typeof state !== "undefined" && state && typeof fx === "function")
      return fx(state, v);
    const sign = v < 0 ? "\u2212" : ""; // tire değil, gerçek eksi işareti
    const abs = Math.abs(v);
    if (abs >= 1e12)
      return `${sign}$${(abs / 1e12).toFixed(2)} ${t("world.unitT")}`;
    if (abs >= 1e9)
      return `${sign}$${(abs / 1e9).toFixed(1)} ${t("world.unitB")}`;
    if (abs >= 1e6)
      return `${sign}$${(abs / 1e6).toFixed(1)} ${t("world.unitM")}`;
    return `${sign}$${int(abs)}`;
  }

  function religionText(religion) {
    if (!religion || typeof religion !== "object") return "—";
    return Object.entries(religion)
      .sort((a, b) => b[1] - a[1])
      .filter(([, v]) => v >= 0.1)
      .map(([name, v]) =>
        isTr()
          ? `${name} %${round1(v).toLocaleString("tr-TR")}`
          : `${data.faithWord?.(name) ?? name} ${round1(v)}%`,
      )
      .join(" · ");
  }

  // --- Askerî güç kademesi (bir kez hesaplanır) ----------------------------
  function powerScore(c) {
    const m = c.military;
    return (
      m.total * 0.5 +
      m.tanks * 10 +
      m.aircraft * 15 +
      m.ships * 30 +
      m.techLevel * 80000 +
      Math.sqrt(Math.max(0, m.defenseBudget)) * 1800
    );
  }

  function buildPowerTiers() {
    if (powerTiers.size) return;
    const list = worldData()?.COUNTRIES;
    if (!Array.isArray(list)) return;
    const ranked = [...list].sort((a, b) => powerScore(b) - powerScore(a));
    ranked.forEach((c, index) => {
      const ratio = index / ranked.length;
      const tier =
        ratio < 0.02
          ? 0
          : ratio < 0.1
            ? 1
            : ratio < 0.25
              ? 2
              : ratio < 0.5
                ? 3
                : 4;
      powerTiers.set(c.id, tier);
    });
  }

  function powerTierText(iso) {
    buildPowerTiers();
    const tier = powerTiers.get(iso);
    return tier == null ? "—" : t(`world.power${tier}`);
  }

  // --- Diplomatik ilişki metni --------------------------------------------
  function relationText(iso) {
    const st = state;
    if (!st) return t("world.relNone");
    const playerIso = playerIsoFor(st.countryId);
    if (playerIso && iso === playerIso) return t("world.relHome");
    const entry = Array.isArray(st.diplomacy)
      ? st.diplomacy.find((e) => e && e.countryId === iso)
      : null;
    if (entry) {
      const flags = [
        entry.trade ? t("world.flagTrade") : "",
        entry.pact ? t("world.flagPact") : "",
        entry.alliance ? t("world.flagAlliance") : "",
      ].filter(Boolean);
      const score = `${int(entry.relation)}/100`;
      return flags.length ? `${score} · ${flags.join(" · ")}` : score;
    }
    const rival = Array.isArray(st.rivals)
      ? st.rivals.find((r) => r && (r.id === iso || r.countryId === iso))
      : null;
    if (rival) return t("world.relRival");
    return t("world.relNeutral");
  }

  // Eski oyun ülke kimliği (ör. "turkiye") → ISO3 ("TUR")
  function playerIsoFor(playerId) {
    if (!playerId) return null;
    const marker = document.querySelector(
      `.map-marker[data-country="${playerId}"]`,
    );
    return marker?.dataset?.iso ?? null;
  }

  // Madde7 — oyunda etkileşime girebileceğimiz ülkeler: yalnız oynanabilir
  // altı ülke (işaretçiler `data-iso` taşır). Diğerleri soluk gösterilir.
  function interactiveIsoSet() {
    const set = new Set();
    document
      .querySelectorAll(".map-marker[data-iso]")
      .forEach((marker) => set.add(marker.dataset.iso));
    return set;
  }

  // --- Ülke yollarını bir kez üret ----------------------------------------
  function buildPaths() {
    if (built || !els.group || !worldData()) return;
    const interactive = interactiveIsoSet();
    const frag = document.createDocumentFragment();
    for (const c of worldData().COUNTRIES) {
      const path = document.createElementNS(SVG_NS, "path");
      path.setAttribute("d", c.path);
      path.setAttribute("id", `wc-${c.id}`);
      path.setAttribute("class", interactive.has(c.id) ? "wc" : "wc dim");
      // axe `aria-prohibited-attr`: path rolü etiketlamayı yasaklar → img rolü
      path.setAttribute("role", "img");
      path.setAttribute("aria-label", countryLabel(c));
      path.dataset.iso = c.id;
      frag.appendChild(path);
    }
    els.group.appendChild(frag);
    built = true;
  }

  // İşaretçileri gerçek merkez koordinatlarına taşı
  function positionMarkers() {
    document.querySelectorAll(".map-marker[data-iso]").forEach((marker) => {
      const c = countryByIso(marker.dataset.iso);
      if (!c || !c.centroid) return;
      marker.style.left = `${(c.centroid[0] / W) * 100}%`;
      marker.style.top = `${(c.centroid[1] / H) * 100}%`;
    });
  }

  // --- Yakınlaştırma / sürükleme ------------------------------------------
  function applyView() {
    if (!els.zoomable) return;
    els.zoomable.style.transform = `translate(${view.tx}px, ${view.ty}px) scale(${view.k})`;
  }

  function clampView() {
    if (!els.canvas) return;
    const rect = els.canvas.getBoundingClientRect();
    const cw = rect.width || 1;
    const ch = rect.height || 1;
    view.tx = Math.min(0, Math.max(cw * (1 - view.k), view.tx));
    view.ty = Math.min(0, Math.max(ch * (1 - view.k), view.ty));
  }

  function zoomAt(px, py, factor) {
    const next = Math.min(MAX_K, Math.max(MIN_K, view.k * factor));
    if (next === view.k) return;
    const ratio = next / view.k;
    view.tx = px - (px - view.tx) * ratio;
    view.ty = py - (py - view.ty) * ratio;
    view.k = next;
    if (next === MIN_K) {
      view.tx = 0;
      view.ty = 0;
    }
    clampView();
    applyView();
  }

  function resetView() {
    view.k = 1;
    view.tx = 0;
    view.ty = 0;
    applyView();
  }

  function mercY(lat) {
    const l = Math.max(-LAT_MAX, Math.min(LAT_MAX, lat));
    return Math.log(Math.tan(Math.PI / 4 + (l * Math.PI) / 360));
  }

  function updateCoords(px, py) {
    if (!els.coords || !els.canvas) return;
    const rect = els.canvas.getBoundingClientRect();
    const ux = (px - view.tx) / view.k;
    const uy = (py - view.ty) / view.k;
    const fx = ux / (rect.width || 1);
    const fy = uy / (rect.height || 1);
    if (fx < 0 || fx > 1 || fy < 0 || fy > 1) return;
    const lon = -180 + fx * 360;
    const yTop = mercY(LAT_MAX);
    const yBot = mercY(-LAT_MAX);
    const my = yTop - fy * (yTop - yBot);
    const lat = ((2 * Math.atan(Math.exp(my)) - Math.PI / 2) * 180) / Math.PI;
    const ns = lat >= 0 ? "N" : "S";
    const ew = lon >= 0 ? "E" : "W";
    coordsTouched = true;
    els.coords.textContent = `${ew} ${Math.abs(lon).toFixed(2)}°  ${ns} ${Math.abs(lat).toFixed(2)}°`;
  }

  // 0.26.0: fare haritaya gelene kadar koordinat yazısı oyuncunun ülkesini
  // gösterir (eskiden her ülkede İstanbul'du).
  let coordsTouched = false;
  function showHomeCoords(home) {
    if (coordsTouched || !els.coords || !home) return;
    const ll = countryByIso(home)?.latlng;
    if (!Array.isArray(ll) || ll.length < 2) return;
    const [lat, lon] = ll.map(Number);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;
    els.coords.textContent = `${lon >= 0 ? "E" : "W"} ${Math.abs(lon).toFixed(2)}°  ${lat >= 0 ? "N" : "S"} ${Math.abs(lat).toFixed(2)}°`;
  }

  // --- Bilgi paneli --------------------------------------------------------
  // 0.0.0-a26 — Y9: kartın 25 bilgi satırı (75 düğüm) kart açılınca kurulur,
  // kart kapanınca ya da harita sekmesi gizliyken boşaltılır. Eskiden satırlar
  // index.html'de duruyordu; kapalı kart her sekmede sayfaya 75 düğüm
  // ekliyordu (Devlet'te Toplum kartı açıkken DOM 2.150 bütçesini aşıyordu).
  // Satır: [kimlik eki, i18n anahtarı, geniş, telefonda ana bilgi].
  const CARD_ROWS = [
    ["pop", "world.pop", false, true],
    ["area", "world.area", false, false],
    ["capital", "world.capital", false, true],
    ["lang", "world.lang", false, false],
    ["religion", "world.religion", false, false],
    ["gov", "world.gov", false, false],
    ["leader", "world.leader", false, true],
    ["gdp", "world.gdp", false, true],
    ["pc", "world.pc", false, false],
    ["inflation", "world.inflation", false, false],
    ["unemp", "world.unemp", false, false],
    ["budget", "world.budget", false, false],
    ["soldiers", "world.soldiers", false, false],
    ["milpower", "world.milpower", false, true],
    ["defense", "world.defense", false, false],
    ["tech", "world.tech", false, false],
    ["relations", "world.relations", true, true],
    ["growth", "world.growth", false, false],
    ["policy", "world.policy", false, false],
    ["debt", "world.debt", false, false],
    ["reserves", "world.reserves", false, false],
    ["exports", "world.exports", false, false],
    ["imports", "world.imports", false, false],
    ["tradebal", "world.tradeBal", false, false],
    ["daily", "world.dailyFlow", true, false],
  ];
  function cardGrid() {
    return els.card?.querySelector?.(".map-card-grid") ?? null;
  }
  function ensureCardGrid() {
    const grid = cardGrid();
    if (!grid || grid.firstElementChild) return;
    const t = (key) => data.i18n?.t?.(key) ?? key;
    const esc = (v) =>
      String(v).replace(
        /[&<>"]/g,
        (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c],
      );
    grid.innerHTML = CARD_ROWS.map(([id, key, wide, main]) => {
      const cls = [wide ? "map-stat-wide" : "", main ? "key-stat" : ""]
        .filter(Boolean)
        .join(" ");
      return `<div${cls ? ` class="${cls}"` : ""}><dt data-i18n="${key}">${esc(t(key))}</dt><dd id="map-stat-${id}">\u2014</dd></div>`;
    }).join("");
  }
  function clearCardGrid() {
    const grid = cardGrid();
    if (grid?.firstChild) grid.replaceChildren();
  }
  function setStat(id, value, live) {
    const el = document.getElementById(id);
    if (!el) return;
    el.textContent = value;
    el.classList.toggle("map-stat-live", Boolean(live));
  }

  // FAZ C2 — canlı dünya ekonomisi (state.worldEcon) varsa statik veriyi ezer
  function liveOf(iso) {
    try {
      if (typeof state === "undefined" || !state) return null;
      return data.worldEcon?.snapshot(state, iso) ?? null;
    } catch {
      return null;
    }
  }

  // Oyuncunun hazine akışı: son 30 günün günlük ortalaması, ABD doları.
  function homeDailyFlow() {
    const sum = data.centralBank?.summary?.(state);
    const days = Math.max(1, Number(sum?.monthly?.days) || 0);
    const unit = data.currency?.UNIT_USD ?? 500000;
    if (!sum?.monthly) return null;
    return {
      income: (Number(sum.monthly.totalIncome) / days) * unit,
      expense: (Number(sum.monthly.totalExpense) / days) * unit,
    };
  }

  function renderDossier(country) {
    if (!els.card || !country) return;
    ensureCardGrid();
    const m = country.military;
    const live = liveOf(country.id);
    setStat("map-card-flag", country.flag || "\u{1f310}");
    setStat("map-card-name", countryLabel(country));
    setStat(
      "map-card-detail",
      `${capitalLabel(country)} \u00b7 ${regionLabel(country)}`,
    );
    // 0.19.0: oyuncunun ülkesinde nüfus oyunla birlikte değişir (Devlet
    // sekmesindeki Toplum panelindeki sayıyla aynı kaynak).
    const isHome =
      typeof state !== "undefined" &&
      state &&
      playerIsoFor(state.countryId) === country.id;
    // Kart kesin sayıyı (ör. 85.878.556) tutar; Toplum modülünün büyüme
    // oranıyla ölçeklenir ki ilk gün sayı sıçramasın.
    const popNow = isHome ? Number(data.society?.populationNow?.(state)) : NaN;
    const popStart = isHome
      ? Number(
          data.society?.populationNow?.({
            countryId: state.countryId,
            society: state.society,
            day: 1,
          }),
        )
      : NaN;
    const popRatio =
      Number.isFinite(popNow) && Number.isFinite(popStart) && popStart > 0
        ? popNow / popStart
        : NaN;
    // 0.26.0: oyuncunun ülkesinde oyundaki nüfusun kendisi yazılır (kart
    // 214 milyon, oyun 217,4 milyon diyordu: iki ayrı başlangıç verisi).
    setStat(
      "map-stat-pop",
      int(
        Number.isFinite(popNow) && popNow > 0
          ? Math.round(popNow * 1e6)
          : Number.isFinite(popRatio)
            ? Math.round(country.population * popRatio)
            : country.population,
      ),
      Number.isFinite(popNow) && popNow > 0,
    );
    setStat("map-stat-area", `${int(country.area)} km\u00b2`);
    setStat("map-stat-capital", capitalLabel(country));
    setStat("map-stat-lang", languageLabel(country.languages) || "\u2014");
    setStat("map-stat-religion", religionText(country.religion));
    setStat("map-stat-gov", country.government || "\u2014");
    // 0.26.0: devlet başkanı kendi ülkesinin dilinde uydurma bir ad
    // (eskiden her ülkede Türkçe ad vardı); oyuncunun ülkesinde oyuncu.
    setStat(
      "map-stat-leader",
      isHome
        ? t("world.leaderYou")
        : // 0.50.0 — oynanabilir rakipte o günkü lider (seçim/darbe sonrası).
          (() => {
            const game = typeof state !== "undefined" ? state : null;
            const rival = (game?.rivals ?? []).find(
              (r) => data.war?.isoFor?.(r.id) === country.id,
            );
            return rival
              ? data.leaders?.rivalLeader?.(game, rival.id)?.name
              : null;
          })() ||
            data.leaderNames?.leaderFor?.(country) ||
            country.leader ||
            "\u2014",
    );
    // Ekonomi: canlı dünya simülasyonu varsa onu göster
    setStat(
      "map-stat-gdp",
      money(live ? live.gdp : country.gdp),
      Boolean(live),
    );
    setStat(
      "map-stat-pc",
      money((live ? live.gdp : country.gdp) / Math.max(1, country.population)),
      Boolean(live),
    );
    // 0.20.0: kendi ülkende enflasyon üst çubuktakiyle aynı kaynaktan.
    const homeInflation = isHome
      ? Number(data.currency?.inflationOf?.(state))
      : NaN;
    const inflationValue = Number.isFinite(homeInflation)
      ? homeInflation
      : live
        ? live.inflation
        : country.inflation;
    setStat(
      "map-stat-inflation",
      Number.isFinite(inflationValue)
        ? pctSign(pct1(inflationValue))
        : "\u2014",
      Boolean(live) || Number.isFinite(homeInflation),
    );
    setStat(
      "map-stat-unemp",
      Number.isFinite(live ? live.unemployment : country.unemployment)
        ? pctSign(pct1(live ? live.unemployment : country.unemployment))
        : "\u2014",
      Boolean(live),
    );
    setStat(
      "map-stat-budget",
      money(live ? live.budgetRevenue : country.budgetRevenue),
      Boolean(live),
    );
    // FAZ C3 — canlı askeri veri (dünya simülasyonu / oyuncu ordusu)
    const milLive = (() => {
      try {
        if (typeof state === "undefined" || !state) return null;
        return data.worldMil?.snapshot(state, country.id) ?? null;
      } catch {
        return null;
      }
    })();
    setStat(
      "map-stat-soldiers",
      int(milLive ? milLive.active : m.total),
      Boolean(milLive),
    );
    setStat(
      "map-stat-milpower",
      milLive
        ? `${powerTierText(country.id)} · ${int(milLive.powerIndex)}`
        : powerTierText(country.id),
      Boolean(milLive),
    );
    setStat(
      "map-stat-defense",
      milLive && milLive.defenseBudget != null
        ? money(milLive.defenseBudget)
        : money(m.defenseBudget),
      Boolean(milLive),
    );
    // 0.21.0: oyundaki ülkelerde (sen ve 5 rakip) oyunun teknoloji
    // seviyesi tek ölçekle; oyun dışı ülkelerde gerçek dünya puanı /10.
    const rivalHere =
      typeof state !== "undefined" && state && Array.isArray(state.rivals)
        ? state.rivals.find((r) => playerIsoFor(r?.id) === country.id)
        : null;
    const gameTech = isHome ? Number(state.tech) : Number(rivalHere?.tech);
    setStat(
      "map-stat-tech",
      Number.isFinite(gameTech)
        ? t("world.techHome").replace("{n}", String(Math.round(gameTech)))
        : `${m.techLevel}/10`,
      Number.isFinite(gameTech),
    );
    setStat("map-stat-relations", relationText(country.id));
    // Madde7 — etkileşimsiz ülke: temel bilgi görünür, not düşülür.
    const note = document.getElementById("map-card-note");
    if (note) {
      const canInteract = interactiveIsoSet().has(country.id);
      note.hidden = canInteract;
      note.textContent = canInteract ? "" : t("world.noInteraction");
    }
    // FAZ C2 — canlı ekonomi alanları
    if (live) {
      setStat(
        "map-stat-growth",
        `${live.growth >= 0 ? "+" : "−"}${pctSign(pct1(Math.abs(live.growth)))}`,
        true,
      );
      setStat(
        "map-stat-policy",
        t(`world.policy.${live.policy}`) || live.policy,
        true,
      );
      setStat("map-stat-debt", money(live.debt), true);
      setStat("map-stat-reserves", money(live.reserves), true);
      setStat("map-stat-exports", money(live.exports), true);
      setStat("map-stat-imports", money(live.imports), true);
      setStat("map-stat-tradebal", money(live.tradeBalance), true);
      // 0.20.0: kendi ülkende günlük gelir/gider hazinenin gerçek akışıdır
      // (merkez bankası defteri, son 30 günün ortalaması); üst çubukla uyuşur.
      const flow = isHome ? homeDailyFlow() : null;
      setStat(
        "map-stat-daily",
        flow
          ? `${money(flow.income)} / ${money(flow.expense)}`
          : `${money(live.dailyIncome)} / ${money(live.dailyExpense)}`,
        true,
      );
    } else {
      setStat("map-stat-growth", "\u2014");
      setStat("map-stat-policy", "\u2014");
      setStat("map-stat-debt", money(country.debt));
      setStat("map-stat-reserves", money(country.forexReserves));
      setStat("map-stat-exports", money(country.exports));
      setStat("map-stat-imports", money(country.imports));
      setStat("map-stat-tradebal", money(country.tradeBalance));
      setStat(
        "map-stat-daily",
        `${money(country.dailyIncome)} / ${money(country.dailyExpense)}`,
      );
    }
    els.card.hidden = false;
    els.card.dataset.iso = country.id;
  }

  function hideDossier() {
    if (els.card) {
      els.card.hidden = true;
      delete els.card.dataset.iso;
      clearCardGrid();
    }
    selectedIso = null;
    autoShow = false; // kullanıcı kapattıysa render kendiliğinden yeniden açmasın
    refreshHighlights();
  }

  // Render sırasında çağrılır: kullanıcı bir seçim yapmadıysa ülkeyi göster
  function showCountryIfIdle(iso) {
    if (!autoShow || selectedIso) return;
    // 0.25.0 — geniş ekranda kart haritanın içinde durur ve açılışta Asya'yı
    // (Hindistan ile Japonya'yı) kapatıyordu; orada yalnız tıklanınca açılır.
    // Telefonda kart haritanın altına yerleştiği için kendiliğinden açılır.
    if (
      typeof globalThis.matchMedia === "function" &&
      !globalThis.matchMedia(NARROW_QUERY).matches
    )
      return;
    selectCountry(iso);
  }

  // 0.19.0: açık kart her çizimde güncellenir (yalnız harita görünürken);
  // önceden kart yalnız tıklanınca dolduğu için 1 yıl sonra da ilk günün
  // rakamlarını gösteriyordu.
  function refreshSelected() {
    if (!selectedIso || !els.card || els.card.hidden) return;
    if (
      document.body.dataset.group &&
      document.body.dataset.group !== "harita"
    ) {
      clearCardGrid();
      return;
    }
    const country = countryByIso(selectedIso);
    if (country) renderDossier(country);
  }

  function selectCountry(iso) {
    const country = countryByIso(iso);
    if (!country) return false;
    selectedIso = iso;
    renderDossier(country);
    refreshHighlights();
    return true;
  }

  // --- Vurgular ------------------------------------------------------------
  function refreshHighlights() {
    if (!els.group) return;
    const st = state;
    const home = st ? playerIsoFor(st.countryId) : null;
    showHomeCoords(home);
    els.group.querySelectorAll("path.wc").forEach((path) => {
      const iso = path.dataset.iso;
      path.classList.toggle("home", Boolean(home) && iso === home);
      path.classList.toggle("selected", iso === selectedIso);
      path.classList.toggle("war", warSet.has(iso));
      path.classList.toggle("occupied", occupiedSet.has(iso));
    });
    document.querySelectorAll(".map-marker").forEach((marker) => {
      const iso = marker.dataset.iso;
      marker.classList.toggle("home", Boolean(home) && iso === home);
      marker.classList.toggle("selected", iso === selectedIso);
    });
  }

  // --- Kurulum -------------------------------------------------------------
  function bindEvents() {
    if (!els.canvas || els.canvas.dataset.worldBound === "1") return;
    els.canvas.dataset.worldBound = "1";

    els.canvas.addEventListener(
      "wheel",
      (event) => {
        if (!els.canvas.contains(event.target)) return;
        event.preventDefault();
        const rect = els.canvas.getBoundingClientRect();
        zoomAt(
          event.clientX - rect.left,
          event.clientY - rect.top,
          event.deltaY < 0 ? 1.22 : 0.82,
        );
      },
      { passive: false },
    );

    els.canvas.addEventListener("pointerdown", (event) => {
      if (
        event.target.closest(
          ".map-zoom-controls, .map-country-card, .map-marker",
        )
      )
        return;
      drag = {
        id: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        moved: 0,
        // setPointerCapture yüzünden pointerup hedefi yol olmaz; başlangıçta kaydet
        path: event.target.closest?.("path[data-iso]") ?? null,
      };
      els.canvas.classList.add("dragging");
      try {
        els.canvas.setPointerCapture(event.pointerId);
      } catch {
        /* yakalama desteklenmiyorsa yok say */
      }
    });

    els.canvas.addEventListener("pointermove", (event) => {
      const rect = els.canvas.getBoundingClientRect();
      if (drag && drag.id === event.pointerId) {
        const dx = event.clientX - drag.x;
        const dy = event.clientY - drag.y;
        drag.moved += Math.abs(dx) + Math.abs(dy);
        drag.x = event.clientX;
        drag.y = event.clientY;
        view.tx += dx;
        view.ty += dy;
        clampView();
        applyView();
        return;
      }
      updateCoords(event.clientX - rect.left, event.clientY - rect.top);
    });

    const endDrag = (event) => {
      if (!drag || drag.id !== event.pointerId) return;
      const { moved, path } = drag;
      drag = null;
      els.canvas.classList.remove("dragging");
      if (moved <= 6 && path) selectCountry(path.dataset.iso);
    };
    els.canvas.addEventListener("pointerup", endDrag);
    els.canvas.addEventListener("pointercancel", () => {
      drag = null;
      els.canvas.classList.remove("dragging");
    });

    const zoomBtn = (id, factor) => {
      const btn = document.getElementById(id);
      if (!btn) return;
      btn.addEventListener("click", () => {
        const rect = els.canvas.getBoundingClientRect();
        zoomAt(rect.width / 2, rect.height / 2, factor);
      });
    };
    zoomBtn("zoom-in", 1.35);
    zoomBtn("zoom-out", 1 / 1.35);
    document.getElementById("zoom-reset")?.addEventListener("click", resetView);

    document
      .getElementById("map-card-close")
      ?.addEventListener("click", hideDossier);

    // İşaretçi tıklaması — oyun başlamadıysa kuruluma, başladıysa bilgi paneline
    document.querySelectorAll(".map-marker[data-iso]").forEach((marker) => {
      const open = () => {
        if (state) selectCountry(marker.dataset.iso);
      };
      marker.addEventListener("click", open);
      marker.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          open();
        }
      });
    });

    window.addEventListener("resize", () => {
      clampView();
      applyView();
    });
  }

  // Telefonda (≤700 px) harita ~300 px yüksekliğinde; üstüne açılan ülke
  // kartı haritanın çoğunu ve seçilen ülkeyi kapatıyordu. Dar ekranda kart
  // haritanın altına taşınır, geniş ekranda haritanın içine geri döner.
  const NARROW_QUERY = "(max-width: 700px)";
  let narrowMedia = null;

  function placeCard() {
    const card = els.card;
    const canvas = els.canvas;
    if (!card || !canvas || typeof canvas.after !== "function") return;
    const narrow = Boolean(narrowMedia?.matches);
    const inCanvas = card.parentElement === canvas;
    if (narrow && inCanvas) canvas.after(card);
    else if (!narrow && !inCanvas) canvas.append(card);
    card.classList.toggle("is-docked", narrow);
  }

  function bindCardPlacement() {
    if (narrowMedia || typeof globalThis.matchMedia !== "function") return;
    narrowMedia = globalThis.matchMedia(NARROW_QUERY);
    if (typeof narrowMedia.addEventListener === "function") {
      narrowMedia.addEventListener("change", placeCard);
    } else if (typeof narrowMedia.addListener === "function") {
      narrowMedia.addListener(placeCard);
    }
  }

  function init() {
    cacheEls();
    buildPaths();
    positionMarkers();
    bindEvents();
    bindCardPlacement();
    placeCard();
    refreshHighlights();
  }

  // 0.31.0: dil değişince harita ülke adları da değişir.
  function relabel() {
    if (!built || !els.group) return;
    for (const c of worldData()?.COUNTRIES ?? []) {
      const path = document.getElementById(`wc-${c.id}`);
      if (path) path.setAttribute("aria-label", countryLabel(c));
    }
  }

  data.worldMap = {
    init,
    relabel,
    buildPaths,
    selectCountry,
    showCountryIfIdle,
    refreshSelected,
    hideDossier,
    refreshHighlights,
    resetView,
    // FAZ C4 için: savaş hâlindeki / işgal edilmiş ülkeleri boyar
    setWarCountries(list) {
      warSet.clear();
      (list || []).forEach((iso) => warSet.add(iso));
      refreshHighlights();
    },
    setOccupiedCountries(list) {
      occupiedSet.clear();
      (list || []).forEach((iso) => occupiedSet.add(iso));
      refreshHighlights();
    },
    getSelected: () => selectedIso,
    getView: () => ({ ...view }),
    countryByIso,
    playerIsoFor,
  };
})(globalThis);

// Harita kurulumu (defer betiği — DOM bu noktada hazır).
if (document.readyState === "loading") {
  document.addEventListener(
    "DOMContentLoaded",
    () => globalThis.YeniUfuklarData.worldMap.init(),
    { once: true },
  );
} else {
  globalThis.YeniUfuklarData.worldMap.init();
}
