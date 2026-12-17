// FAZ C1 — dünya verisi üretici: GeoJSON geometrisi + mledoze metadate +
// World Bank ekonomisi + derlenmiş din/yönetim/askeri/ekonomi oranlarını
// birleştirip src/data/world.js dosyasını oluşturur.
// (Geliştirme aracı; oyun koduna dahil değildir.)
import fs from "node:fs";
import {
  GOVERN,
  RELIGION,
  REGION_DEFAULT_RELIGION,
  REGION_DEFAULT_GOVERN,
} from "./curated.mjs";
import { MILITARY } from "./military.mjs";
import { ECON, REGION_ECON, TOURISM_LEADERS } from "./build-econ.mjs";

const ROOT = new URL("..", import.meta.url).pathname;
const geo = JSON.parse(fs.readFileSync("/tmp/world.geo.json", "utf8"));
const mc = JSON.parse(fs.readFileSync("/tmp/mc.json", "utf8"));

const wb = {};
for (const [key, file] of [
  ["gdp", "wb_gdp.json"],
  ["gdpPerCapita", "wb_NY.GDP.PCAP.CD.json"],
  ["inflation", "wb_FP.CPI.TOTL.ZG.json"],
  ["unemployment", "wb_SL.UEM.TOTL.ZS.json"],
  ["population", "wb_SP.POP.TOTL.json"],
]) {
  const raw = JSON.parse(fs.readFileSync(`/tmp/${file}`, "utf8"));
  for (const row of raw[1] ?? []) {
    const iso = row.countryiso3code;
    if (!iso || row.value == null) continue;
    wb[iso] ??= {};
    if (wb[iso][key] == null) wb[iso][key] = Number(row.value);
  }
}
const byCca3 = new Map(mc.map((c) => [c.cca3, c]));

// --- Mercator projeksiyonu ---
const W = 1000,
  H = 520,
  LON0 = -180,
  LAT_MAX = 83;
const mercY = (lat) => {
  const l = Math.max(-LAT_MAX, Math.min(LAT_MAX, lat));
  return Math.log(Math.tan(Math.PI / 4 + (l * Math.PI) / 360));
};
const yTop = mercY(LAT_MAX),
  yBot = mercY(-LAT_MAX);
const project = ([lon, lat]) => [
  ((lon - LON0) / 360) * W,
  ((yTop - mercY(lat)) / (yTop - yBot)) * H,
];

function simplify(ring, tol = 0.7) {
  const out = [];
  for (const pt of ring) {
    const [x, y] = project(pt);
    const prev = out[out.length - 1];
    if (!prev || Math.hypot(x - prev[0], y - prev[1]) >= tol) out.push([x, y]);
  }
  return out;
}
function ringArea(pts) {
  let a = 0;
  for (let i = 0; i < pts.length; i += 1) {
    const [x1, y1] = pts[i],
      [x2, y2] = pts[(i + 1) % pts.length];
    a += x1 * y2 - x2 * y1;
  }
  return Math.abs(a) / 2;
}
function toPath(rings) {
  let d = "";
  for (const ring of rings) {
    const pts = simplify(ring);
    if (pts.length < 4 || ringArea(pts) < 1.2) continue;
    d += `M${pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join("L")}Z`;
  }
  return d;
}
function centroid(rings) {
  let best = null,
    bestA = -1;
  for (const ring of rings) {
    const pts = simplify(ring, 3);
    if (pts.length < 3) continue;
    const a = ringArea(pts);
    if (a > bestA) {
      bestA = a;
      best = pts;
    }
  }
  if (!best) return null;
  let sx = 0,
    sy = 0;
  for (const [x, y] of best) {
    sx += x;
    sy += y;
  }
  return [
    Math.round((sx / best.length) * 10) / 10,
    Math.round((sy / best.length) * 10) / 10,
  ];
}

const R = (n) => Math.round(n);
const R1 = (n) => Math.round(n * 10) / 10;
const clampN = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

function religionFor(iso, meta) {
  if (RELIGION[iso]) return RELIGION[iso];
  const sub = meta.subregion;
  for (const key of Object.keys(REGION_DEFAULT_RELIGION))
    if (sub === key || meta.region === key || sub?.startsWith(key))
      return REGION_DEFAULT_RELIGION[key];
  if (meta.region === "Europe")
    return REGION_DEFAULT_RELIGION["Western Europe"];
  if (meta.region === "Africa")
    return REGION_DEFAULT_RELIGION["Western Africa"];
  if (meta.region === "Asia") return REGION_DEFAULT_RELIGION["Southern Asia"];
  if (meta.region === "Americas")
    return REGION_DEFAULT_RELIGION["South America"];
  if (meta.region === "Oceania") return REGION_DEFAULT_RELIGION.Oceania;
  return REGION_DEFAULT_RELIGION["Western Europe"];
}
function governFor(iso, meta) {
  if (GOVERN[iso]) return GOVERN[iso];
  const sub = meta.subregion;
  for (const key of Object.keys(REGION_DEFAULT_GOVERN))
    if (sub === key || meta.region === key || sub?.startsWith(key))
      return REGION_DEFAULT_GOVERN[key];
  if (meta.region === "Europe") return REGION_DEFAULT_GOVERN["Western Europe"];
  if (meta.region === "Africa") return REGION_DEFAULT_GOVERN["Western Africa"];
  if (meta.region === "Asia") return REGION_DEFAULT_GOVERN["Southern Asia"];
  if (meta.region === "Americas") return REGION_DEFAULT_GOVERN["South America"];
  if (meta.region === "Oceania") return REGION_DEFAULT_GOVERN.Oceania;
  return REGION_DEFAULT_GOVERN["Western Europe"];
}
function econRatios(iso, meta) {
  if (ECON[iso]) return ECON[iso];
  const sub = meta.subregion;
  for (const key of Object.keys(REGION_ECON))
    if (sub === key || meta.region === key || sub?.startsWith(key))
      return REGION_ECON[key];
  if (meta.region === "Europe") return REGION_ECON["Western Europe"];
  if (meta.region === "Africa") return REGION_ECON["Western Africa"];
  if (meta.region === "Asia") return REGION_ECON["Southern Asia"];
  if (meta.region === "Americas") return REGION_ECON["South America"];
  if (meta.region === "Oceania") return REGION_ECON.Oceania;
  return REGION_ECON["Western Europe"];
}
function militaryFor(iso, gdp, gdpPerCapita, population) {
  const row = MILITARY[iso];
  if (row) {
    const [active, reserve, param, budget, tanks, aircraft, ships, tech] = row;
    return { active, reserve, param, budget, tanks, aircraft, ships, tech };
  }
  // Ülkenin büyüklüğüne ve gelir düzeyine göre gerçekçi türetme
  const income = gdpPerCapita || 5000;
  const size = population || 1_000_000;
  const rich = income > 25000;
  const tech = income > 40000 ? 8 : income > 15000 ? 6 : income > 6000 ? 4 : 2;
  const active =
    Math.round(clampN(size * (rich ? 0.0015 : 0.004), 500, 400000) / 100) * 100;
  const reserve = Math.round((active * (rich ? 1.2 : 0.5)) / 100) * 100;
  const budget = Math.round((gdp || size * 2000) * (rich ? 0.025 : 0.014));
  return {
    active,
    reserve,
    param: Math.round(active * 0.15),
    budget,
    tanks: Math.round(active * 0.004),
    aircraft: Math.round(active * 0.0012),
    ships: size > 40_000_000 ? 40 : 8,
    tech,
  };
}

const SKIP = new Set(["ATA", "GRL"]);
const countries = [];
let matched = 0,
  missing = 0,
  noPath = 0;

for (const feature of geo.features) {
  const iso = feature.id;
  if (!iso || SKIP.has(iso)) continue;
  const meta = byCca3.get(iso);
  if (!meta) {
    missing += 1;
    continue;
  }
  matched += 1;
  const geom = feature.geometry;
  const rings =
    geom.type === "Polygon"
      ? geom.coordinates
      : geom.type === "MultiPolygon"
        ? geom.coordinates.flat()
        : [];
  const path = toPath(rings);
  const center = centroid(rings);
  if (!path || !center) {
    noPath += 1;
    continue;
  }

  const econ = wb[iso] ?? {};
  const name = meta.name?.common ?? feature.properties?.name ?? iso;
  const population = Math.round(econ.population ?? meta.population ?? 0);
  const gdp = Math.round(econ.gdp ?? population * (econ.gdpPerCapita ?? 5000));
  const gdpPerCapita = Math.round(
    econ.gdpPerCapita ?? (population ? gdp / population : 0),
  );
  const [
    debtRatio,
    openness,
    taxRatio,
    tourismShare,
    indShare,
    agriShare,
    energyShare,
    reserveRatio,
  ] = econRatios(iso, meta);
  const govRel = governFor(iso, meta);
  const mil = militaryFor(iso, gdp, gdpPerCapita, population);

  const budgetRevenue = R(gdp * taxRatio);
  const budgetExpense = R(
    budgetRevenue * (1 + (debtRatio > 100 ? 0.18 : 0.08)),
  );
  const exports = R(gdp * openness * 0.5);
  const imports = R(exports * (0.94 + (iso.charCodeAt(0) % 12) / 100)); // hafif açık
  const tourismRevenue = R(gdp * (TOURISM_LEADERS[iso] ?? tourismShare));
  const forexReserves = R(gdp * reserveRatio);

  // Askerî ekonomi (aylık ücret: kişi başı gelirin0.6–1.2 katı ölçeğinde)
  const monthlyPay = R(
    clampN(
      (gdpPerCapita / 12) * (mil.tech >= 8 ? 1.6 : mil.tech >= 6 ? 1.1 : 0.7),
      60,
      6000,
    ),
  );
  const totalPersonnel = mil.active + mil.reserve + mil.param;
  const personnelCostYear = R(totalPersonnel * monthlyPay * 12);
  const groundForces = R(mil.active * 0.55);
  const airForce = R(mil.active * 0.15);
  const navy = R(mil.active * 0.12);

  const languages = Object.values(meta.languages ?? {});
  // Türkçe ülke adı (mledoze `translations.tur`) — ilk harf Türkçe büyük harfle
  const trRaw = meta.translations?.tur?.common ?? "";
  const nameTR = trRaw
    ? trRaw.charAt(0).toLocaleUpperCase("tr-TR") + trRaw.slice(1)
    : name;
  countries.push({
    id: iso,
    name,
    nameTR,
    shortName: name.length > 15 ? name.slice(0, 15) : name,
    shortNameTR: nameTR.length > 16 ? nameTR.slice(0, 16) : nameTR,
    flag: meta.flag ?? "🏳",
    capital: (meta.capital ?? [])[0] ?? "—",
    population,
    area: Math.round(meta.area ?? 0),
    languages,
    region: meta.region ?? "—",
    subregion: meta.subregion ?? "",
    latlng: meta.latlng ?? [0, 0],
    borders: meta.borders ?? [],
    landlocked: Boolean(meta.landlocked),
    // FAZ C2 — ekonomi
    gdp,
    gdpPerCapita,
    inflation: R1(econ.inflation ?? 0),
    unemployment: R1(econ.unemployment ?? 0),
    budgetRevenue,
    budgetExpense,
    debt: R((gdp * debtRatio) / 100),
    dailyIncome: R(budgetRevenue / 365),
    dailyExpense: R(budgetExpense / 365),
    monthlyIncome: R(budgetRevenue / 12),
    monthlyExpense: R(budgetExpense / 12),
    yearlyIncome: budgetRevenue,
    taxRevenue: budgetRevenue,
    kdvRevenue: R(budgetRevenue * 0.34),
    exports,
    imports,
    tradeBalance: exports - imports,
    industrialProduction: R(gdp * indShare),
    agriculturalProduction: R(gdp * agriShare),
    energyProduction: R(gdp * energyShare),
    tourismRevenue,
    forexReserves,
    // FAZ C7 — din & kültür
    religion: religionFor(iso, meta),
    government: govRel[0],
    leader: govRel[1],
    // FAZ C3 — askeriye
    military: {
      total: totalPersonnel,
      active: mil.active,
      reserve: mil.reserve,
      paramilitary: mil.param,
      groundForces,
      airForce,
      navy,
      dailyPay: R(monthlyPay / 30),
      monthlyPay,
      personnelCostDaily: R(personnelCostYear / 365),
      personnelCostMonthly: R(personnelCostYear / 12),
      personnelCostYearly: personnelCostYear,
      maintenanceCostDaily: R((mil.budget * 0.35) / 365),
      defenseBudget: mil.budget,
      researchBudget: R(mil.budget * 0.12),
      productionCost: R(mil.budget * 0.3),
      tanks: mil.tanks,
      aircraft: mil.aircraft,
      ships: mil.ships,
      techLevel: mil.tech,
      readiness: 60 + mil.tech * 4,
    },
    // FAZ C1 — coğrafya
    path,
    centroid: center,
  });
}

countries.sort((a, b) => b.population - a.population);

const out = `"use strict";

// FAZ C1–C3 — Gerçek dünya verisi: coğrafi sınırlar (Mercator SVG yolları),
// metadate, World Bank ekonomisi, derlenmiş din/yönetim/askeri veriler.
// Kaynaklar: Natural Earth (world.geo.json), mledoze/countries, World Bank
// API (GSYİH, kişi başı gelir, enflasyon, işsizlik, nüfus) + kamuya açık
// askerî/dinî/yönetim bilgileri. Geliştirme aracı: tools/build-world.mjs
(function (global) {
  const data = global.YeniUfuklarData || (global.YeniUfuklarData = {});
  data.world = {
    MAP: { width: ${W}, height: ${H}, latMax: ${LAT_MAX} },
    COUNTRIES: ${JSON.stringify(countries, null, 0)},
  };
})(globalThis);
`;
fs.writeFileSync(`${ROOT}src/data/world.js`, out);
console.log(
  `ülkeler: ${countries.length} (eşleşen ${matched}, eşleşmeyen ${missing}, yolsuz ${noPath})`,
);
console.log(`boyut: ${(out.length / 1024).toFixed(0)} KB → src/data/world.js`);
const tr = countries.find((c) => c.id === "TUR");
console.log(
  "TUR:",
  JSON.stringify({
    name: tr.name,
    capital: tr.capital,
    gdp: tr.gdp,
    pc: tr.gdpPerCapita,
    debt: tr.debt,
    mil: tr.military.total,
    tech: tr.military.techLevel,
    religion: tr.religion,
    gov: tr.government,
    leader: tr.leader,
  }),
);
