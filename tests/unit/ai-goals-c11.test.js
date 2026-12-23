"use strict";

// FAZ C11 — AI ülkeler birim testleri:
//6 hedef alanı, hedef atama, memnuniyet formülü, günlük tik,
// **oyuncuya ayrıcalık YOK** (aynı kurallar), kayıt uyumu.

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "../..");
const dataFiles = ["src/core/i18n.js", "src/core/ai-goals.js"];

function readProjectFile(file) {
  return fs.readFileSync(path.join(root, file), "utf8");
}

function loadData() {
  const context = vm.createContext({});
  for (const file of dataFiles) {
    vm.runInContext(readProjectFile(file), context, { filename: file });
  }
  return context.YeniUfuklarData;
}

const data = loadData();
const A = data.aiGoals;

const plain = (value) => JSON.parse(JSON.stringify(value));

function seeded(seed = 5150) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function freshState(over = {}) {
  return {
    day: 1,
    countryId: "turkiye",
    money: 2000,
    stability: 65,
    tech: 3,
    industry: 2,
    ended: false,
    aiGoals: null,
    rivals: [
      {
        id: "abd",
        name: "ABD",
        money: 2000,
        stability: 65,
        power: 3,
        industry: 2,
        tech: 3,
        personality: "aggressive",
      },
      {
        id: "almanya",
        name: "Almanya",
        money: 2000,
        stability: 65,
        power: 3,
        industry: 2,
        tech: 3,
        personality: "diplomatic",
      },
    ],
    diplomacy: [
      { countryId: "abd", relation: 50, trade: true },
      { countryId: "almanya", relation: 50, trade: false },
    ],
    ...over,
  };
}

// ------------------------------------------------------------------ HEDEFLER

test("6 hedef alanı tanımlı: ekonomik/siyasi/diplomatik/savunma/iç/ticaret", () => {
  const ids = A.DOMAINS.map((d) => d.id);
  assert.deepEqual(plain(ids), [
    "ekonomik",
    "siyasi",
    "diplomatik",
    "savunma",
    "ic",
    "ticaret",
  ]);
  for (const d of A.DOMAINS) {
    // 0.28.0: etiket iki dilli.
    assert.ok(
      typeof d.label?.tr === "string" && d.label.tr.length > 3,
      "etiket (tr)",
    );
    assert.ok(
      typeof d.label?.en === "string" && d.label.en.length > 3,
      "etiket (en)",
    );
    assert.ok(typeof d.icon === "string" && d.icon, "ikon");
    assert.equal(typeof d.base, "function", "hedef üretici");
    assert.equal(typeof d.measure, "function", "ölçüm");
    const ctx = { money: 1000, stability: 60, power: 2, industry: 1, tech: 2 };
    const target = d.base(ctx);
    assert.ok(Number.isFinite(target) && target > 0, `${d.id} hedef >0`);
    assert.ok(Number.isFinite(d.measure(ctx)), `${d.id} ölçüm sayısal`);
  }
  assert.equal(new Set(ids).size, 6, "alanlar tekil");
});

test("ensure kayıt kurar ve normalizeState bozuk kaydı onarır", () => {
  const st = freshState();
  A.normalizeState(st);
  assert.deepEqual(plain(st.aiGoals), {}, "başlangıçta kayıt yok");

  const entry = A.ensure(st, "abd");
  assert.equal(
    entry.satisfaction,
    A.SATISFACTION_START,
    "başlangıç memnuniyeti",
  );
  assert.deepEqual(plain(entry.goals), [], "hedef yok");
  assert.equal(entry.lastDay, 0);

  const dirty = {
    aiGoals: {
      abd: {
        goals: [
          { domain: "ekonomik", target: 100, current: 50 },
          { domain: "boyle-alan", target: 10 },
          { domain: "siyasi" }, // hedefsiz
          "bozuk",
        ],
        satisfaction: 999,
        lastDay: -4,
      },
      "": { goals: null, satisfaction: "x" },
    },
  };
  A.normalizeState(dirty);
  assert.equal(dirty.aiGoals.abd.goals.length, 1, "geçerli hedef kaldı");
  assert.equal(dirty.aiGoals.abd.goals[0].domain, "ekonomik");
  assert.equal(dirty.aiGoals.abd.satisfaction, 100, "100'e kırpıldı");
  assert.equal(dirty.aiGoals.abd.lastDay, 0, "negatif gün onarıldı");
  // Bozuk alt alanlar onarılır (anahtar korunur, içerik sağlamlaştırılır).
  assert.deepEqual(
    plain(dirty.aiGoals[""].goals),
    [],
    "bozuk hedefler ayıklanır",
  );
  assert.equal(
    dirty.aiGoals[""].satisfaction,
    A.SATISFACTION_START,
    "memnuniyet onarıldı",
  );
});

// ------------------------------------------------------------ HEDEF ATAMA

test("assignGoals1-2 aktif hedef atar ve sınırı aşmaz", () => {
  const st = freshState();
  A.normalizeState(st);
  const rng = seeded(11);
  const goals = A.assignGoals(st, "abd", rng);
  assert.ok(
    goals.length >= 1 && goals.length <= A.MAX_ACTIVE_GOALS,
    `hedef sayısı: ${goals.length}`,
  );
  const domains = goals.map((g) => g.domain);
  assert.equal(new Set(domains).size, domains.length, "alan tekrarı yok");
  for (const g of goals) {
    assert.ok(
      A.DOMAINS.some((d) => d.id === g.domain),
      "geçerli alan",
    );
    assert.ok(Number.isFinite(g.target) && g.target > 0, "hedef >0");
    assert.equal(g.done, false);
    assert.ok(Number.isFinite(g.day));
  }
  // Tekrarlı çağrı alanı doldurmaz
  const again = A.assignGoals(st, "abd", rng);
  assert.equal(again.length, goals.length, "yeni hedef eklenmedi");
});

test("kişilik hedef önceliğini etkiler", () => {
  const st = freshState();
  A.normalizeState(st);
  const pickDomains = (personality) => {
    const s = freshState({
      rivals: [
        {
          id: "x",
          name: "X",
          personality,
          money: 0,
          stability: 20,
          power: 0,
          industry: 0,
          tech: 0,
        },
      ],
    });
    A.normalizeState(s);
    const goals = A.assignGoals(s, "x", () => 0.99); // neredeyse hiç seçim yapmaz → en yüksek öncelik
    return goals.map((g) => g.domain);
  };
  const agg = pickDomains("aggressive");
  const dip = pickDomains("diplomatic");
  assert.ok(
    agg.includes("savunma") || agg.includes("ekonomik"),
    `saldırgan: ${agg}`,
  );
  assert.ok(
    dip.includes("diplomatik") || dip.includes("ticaret"),
    `diplomat: ${dip}`,
  );
});

// ------------------------------------------------------- MEMNUNİYET FORMÜLÜ

test("memnuniyet = ilerleme60 + istikrar20 + rezerv20", () => {
  const st = freshState({ money: 5000, stability: 100 });
  A.normalizeState(st);
  const entry = A.ensure(st, st.countryId);
  entry.goals = [
    { domain: "ekonomik", target: 1000, current: 1000, done: true, day: 1 },
  ];
  // ilerleme1.0 (%60) + istikrar1.0 (%20) + rezerv yüksek (%20)
  // Not: ölçüm OYUNCU üzerinden (state.money/state.stability orada geçerli).
  const sat = A.satisfactionOf(st, st.countryId);
  assert.ok(sat >= 95, `tam memnuniyet: ${sat}`);

  entry.goals = [
    { domain: "ekonomik", target: 1000, current: 0, done: false, day: 1 },
  ];
  const low = A.satisfactionOf(st, st.countryId);
  assert.ok(low < sat, `düşük ilerleme daha düşük: ${low} < ${sat}`);
  assert.ok(low >= 20 && low <= 60, `aralık: ${low}`);
});

// --------------------------------------------------- OYUNCUYA AYRICALIK YOK

test("OYUNCUYA AYRICALIK YOK: aynı veri → aynı memnuniyet", () => {
  const st = freshState({ money: 3000, stability: 70, tech: 4, industry: 3 });
  A.normalizeState(st);
  // Rakiple oyuncunun ölçüm bağlamını birebir aynı yap
  st.rivals[0].money = st.money;
  st.rivals[0].stability = st.stability;
  st.rivals[0].power = st.tech; // oyuncu power = state.tech
  st.rivals[0].industry = st.industry;
  st.rivals[0].tech = st.tech;

  // Aynı hedefleri ver
  const goals = [
    { domain: "ekonomik", target: 4000, current: 3000, done: false, day: 1 },
    { domain: "siyasi", target: 80, current: 70, done: false, day: 1 },
  ];
  A.ensure(st, st.countryId).goals = plain(goals);
  A.ensure(st, "abd").goals = plain(goals);

  const player = A.satisfactionOf(st, st.countryId);
  const rival = A.satisfactionOf(st, "abd");
  assert.equal(
    player,
    rival,
    `aynı kurallar: oyuncu ${player} = rakip ${rival}`,
  );
  assert.ok(Number.isFinite(player) && player >= 0 && player <= 100);
});

test("OYUNCUYA AYRICALIK YOK: contextOf aynı alanları döndürür", () => {
  const st = freshState({ money: 3000, stability: 70, tech: 4, industry: 3 });
  A.normalizeState(st);
  st.rivals[0].money = st.money;
  st.rivals[0].stability = st.stability;
  st.rivals[0].power = st.tech;
  st.rivals[0].industry = st.industry;
  st.rivals[0].tech = st.tech;

  const p = A.contextOf(st, st.countryId);
  const r = A.contextOf(st, "abd");
  assert.ok(p && r, "bağlam var");
  for (const key of [
    "money",
    "stability",
    "power",
    "industry",
    "tech",
    "__avgRelation",
    "__tradeCount",
  ]) {
    assert.ok(key in p, `oyuncu ${key} var`);
    assert.ok(key in r, `rakip ${key} var`);
    assert.equal(p[key], r[key], `${key} eşit: ${p[key]} vs ${r[key]}`);
  }
});

// ------------------------------------------------------------------ TİK

test("tickDaily ilerlemeyi günceller, tamamlanınca bonus verir", () => {
  const st = freshState({ day: 5, money: 5000, stability: 90 });
  A.normalizeState(st);
  const entry = A.ensure(st, st.countryId);
  entry.goals = [
    { domain: "siyasi", target: 80, current: 0, done: false, day: 1 },
  ];
  entry.satisfaction = 50;
  const before = entry.satisfaction;

  const out = A.tickDaily(st, st.countryId, seeded(3));
  assert.ok(out, "tik döndü");
  assert.equal(out.countryId, st.countryId);
  assert.ok(
    !entry.goals.some((g) => g.domain === "siyasi"),
    "tamamlanan hedef kaldırıldı",
  );
  assert.ok(entry.goals.length >= 1, "yeni hedef atandı");
  assert.ok(
    entry.satisfaction > before,
    `memnuniyet arttı: ${before} → ${entry.satisfaction}`,
  );
  assert.ok(out.completed.includes("siyasi"), "tamamlanan alan");
  assert.ok(entry.goals.length >= 1, "yeni hedef atandı");
});

test("tickDaily geciken hedefte memnuniyeti düşürür", () => {
  const st = freshState({ day: 5, money: 0, stability: 30 });
  A.normalizeState(st);
  const entry = A.ensure(st, "abd");
  entry.goals = [
    { domain: "ekonomik", target: 999999, current: 0, done: false, day: 1 },
  ];
  entry.satisfaction = 60;
  A.tickDaily(st, "abd", seeded(7));
  assert.ok(entry.satisfaction < 60, `düştü: ${entry.satisfaction}`);
  assert.ok(entry.satisfaction >= A.SATISFACTION_MIN);
});

test("tickDaily günde bir kez çalışır ve bitmiş oyunu atlar", () => {
  const st = freshState({ day: 10 });
  A.normalizeState(st);
  assert.ok(A.tickDaily(st, "abd", seeded(1)), "ilk tik");
  assert.equal(
    A.tickDaily(st, "abd", seeded(1)),
    null,
    "aynı gün ikinci tik yok",
  );
  st.day += 1;
  assert.ok(A.tickDaily(st, "abd", seeded(1)), "ertesi gün");

  const ended = freshState({ day: 20, ended: true });
  A.normalizeState(ended);
  assert.equal(A.tickDaily(ended, "abd", seeded(1)), null, "oyun bitti");
});

// -------------------------------------------------------------- RAPOR

test("report hedefleri ilerleme oranıyla döndürür", () => {
  const st = freshState();
  A.normalizeState(st);
  const entry = A.ensure(st, "abd");
  entry.goals = [
    { domain: "ekonomik", target: 2000, current: 500, done: false, day: 1 },
    { domain: "ticaret", target: 4, current: 4, done: false, day: 1 },
  ];
  entry.satisfaction = 42;
  const rep = A.report(st, "abd");
  assert.equal(rep.satisfaction, 42);
  assert.equal(rep.goals.length, 2);
  assert.equal(rep.goals[0].domain, "ekonomik");
  assert.ok(
    Math.abs(rep.goals[0].progress - 0.25) < 1e-9,
    `ilerleme: ${rep.goals[0].progress}`,
  );
  assert.equal(rep.goals[1].progress, 1, "tamamlanmış hedef %100");
  assert.ok(rep.goals[0].label.length > 3, "etiket");
  assert.ok(rep.goals[0].icon.length > 0, "ikon");
});

// --------------------------------------------------------------- UZUN KOŞU

test("300 günlük koşu: memnuniyet sınırlı, hedefler tazelenir", () => {
  const st = freshState({ day: 1 });
  A.normalizeState(st);
  const rng = seeded(9090);
  let completions = 0;
  for (let i = 0; i < 300; i++) {
    st.day += 1;
    // Tüm hedef alanlarını hareket ettir ki hedefler tamamlanabilsin.
    st.money = Math.round(500 + rng() * 5000);
    st.stability = Math.round(20 + rng() * 80);
    st.tech = 1 + Math.floor(rng() * 6);
    st.industry = Math.floor(rng() * 6);
    st.military = { techLevel: st.tech };
    for (const d of st.diplomacy) {
      d.relation = Math.round(rng() * 100);
      d.trade = rng() < 0.6;
    }
    for (const r of st.rivals) {
      r.money = st.money;
      r.stability = st.stability;
      r.power = 1 + Math.floor(rng() * 8);
      r.industry = st.industry;
      r.tech = st.tech;
    }
    for (const id of [st.countryId, ...st.rivals.map((r) => r.id)]) {
      const out = A.tickDaily(st, id, rng);
      if (out?.completed?.length) completions += out.completed.length;
      const entry = A.ensure(st, id);
      assert.ok(
        entry.satisfaction >= A.SATISFACTION_MIN &&
          entry.satisfaction <= A.SATISFACTION_MAX,
        `memnuniyet sınırlı: ${entry.satisfaction}`,
      );
      assert.ok(entry.goals.length <= A.MAX_ACTIVE_GOALS, "hedef sınırı");
      for (const g of entry.goals) {
        assert.ok(
          A.DOMAINS.some((d) => d.id === g.domain),
          "geçerli alan",
        );
      }
    }
  }
  assert.ok(completions > 0, `en az bir hedef tamamlandı (${completions})`);
});
