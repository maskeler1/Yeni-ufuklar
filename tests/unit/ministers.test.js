"use strict";

// FAZ B2 — Bakanlık sistemi birim testleri:
// 12 bakanlık, her biri için asgari4 rastgele aday (kadın + erkek, farklı
// isimler), aday özellikleri, atama/görevden alma + geçmiş, tek aday tek
// bakanlık kuralı ve kayıt sürümü tamamlama.

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "../..");
const dataFiles = [
  "src/core/game-config.js",
  "src/core/taxes.js",
  "src/core/i18n.js",
  "src/core/ministers.js",
  "src/core/save-validation.js",
];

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
const M = data.ministers;

// vm realmsinden gelen diziler/nesneler deepStrictEqual için "yabancı"
// prototiptir; düz kopyaya çevrilerek karşılaştırılır.
const plain = (value) => JSON.parse(JSON.stringify(value));

/** Sabit tohumlu rng — testlerde tekrarlanabilir havuz için. */
function seeded(seed = 12345) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function baseState(overrides = {}) {
  return {
    id: "state-1",
    version: 1,
    countryId: "almanya",
    day: 1,
    money: 10000,
    energy: 50,
    food: 50,
    science: 20,
    stability: 60,
    popularity: 50,
    industry: 50,
    agriculture: 40,
    population: 500000,
    unemployment: 8,
    inflation: 5,
    growth: 1.5,
    researchId: null,
    researchPoints: 0,
    researchProgress: 0,
    researchQueue: [],
    factionAppointments: [],
    factionCrisisDay: 0,
    taxRates: data.taxes.defaultRates(),
    taxHistory: [],
    cabinet: { pool: [], appointed: {} },
    ministerHistory: [],
    cabinetProposals: [],
    ...overrides,
  };
}

test("on iki bakanlık tanımlı ve i18n karşılıkları eksiksiz", () => {
  assert.equal(M.MINISTRIES.length, 12);
  const ids = M.MINISTRIES.map((m) => m.id);
  assert.equal(new Set(ids).size, 12, "bakanlık kimlikleri tekil");

  // Zorunlu bakanlıklar
  for (const required of [
    "icisleri",
    "disisleri",
    "saglik",
    "ulasim",
    "tarim",
    "savunma",
    "hazine",
    "adalet",
    "egitim",
    "enerji",
  ])
    assert.ok(ids.includes(required), `${required} bakanlığı eksik`);

  for (const ministry of M.MINISTRIES) {
    assert.ok(ministry.domain, `${ministry.id} alan adı eksik`);
    assert.ok(
      data.i18n.DICT.tr[`ministry.${ministry.id}`],
      `TR ministry.${ministry.id} eksik`,
    );
    assert.ok(
      data.i18n.DICT.en[`ministry.${ministry.id}`],
      `EN ministry.${ministry.id} eksik`,
    );
    assert.ok(
      data.i18n.DICT.tr[`expertise.${ministry.domain}`],
      `TR expertise.${ministry.domain} eksik`,
    );
    assert.ok(
      data.i18n.DICT.en[`expertise.${ministry.domain}`],
      `EN expertise.${ministry.domain} eksik`,
    );
  }
});

test("havuz her bakanlık için en az4 aday üretir, isimler tekil, kadın+erkek var", () => {
  const state = baseState();
  M.ensurePool(state, seeded());

  const pool = state.cabinet.pool;
  assert.equal(pool.length, M.MINISTRIES.length * M.POOL_PER_MINISTRY);

  const names = new Set();
  for (const ministry of M.MINISTRIES) {
    const list = pool.filter((c) => c.expertise === ministry.domain);
    assert.ok(
      list.length >= M.POOL_PER_MINISTRY,
      `${ministry.id} için ${list.length} aday (<${M.POOL_PER_MINISTRY})`,
    );
    const genders = new Set(list.map((c) => c.gender));
    assert.ok(
      genders.has("m") && genders.has("f"),
      `${ministry.id} adaylarında kadın+erkek yok`,
    );
  }

  for (const candidate of pool) {
    const key = `${candidate.firstName} ${candidate.lastName}`;
    assert.ok(!names.has(key), `yinelenen isim: ${key}`);
    names.add(key);
  }
  assert.ok(
    pool.some((c) => c.gender === "f"),
    "havuzda kadın aday yok",
  );
  assert.ok(
    pool.some((c) => c.gender === "m"),
    "havuzda erkek aday yok",
  );
});

test("aday özellikleri eksiksiz ve geçerli aralıkta", () => {
  const state = baseState();
  M.ensurePool(state, seeded(999));

  for (const c of state.cabinet.pool) {
    assert.ok(c.id && typeof c.id === "string", "id eksik");
    assert.ok(c.firstName && c.lastName, "ad/soyad eksik");
    assert.ok(c.gender === "m" || c.gender === "f", `cinsiyet: ${c.gender}`);
    assert.ok(c.age >= 24 && c.age <= 68, `yaş: ${c.age}`);
    assert.ok(
      c.portrait &&
        typeof c.portrait.initials === "string" &&
        c.portrait.initials.length >= 2 &&
        Number.isFinite(c.portrait.hue),
      "portre eksik",
    );
    assert.ok(
      M.EDUCATION.some((e) => e.id === c.education),
      `eğitim: ${c.education}`,
    );
    assert.ok(typeof c.profession === "string" && c.profession.length > 2);
    assert.ok(typeof c.expertise === "string" && c.expertise.length > 2);
    assert.ok(
      c.experience >= 0 && c.experience <= 46,
      `tecrübe: ${c.experience}`,
    );
    assert.ok(c.ability >= 30 && c.ability <= 95, `başarı: ${c.ability}`);
    assert.ok(
      c.popularity >= 25 && c.popularity <= 100,
      `itibar: ${c.popularity}`,
    );
    assert.ok(c.loyalty >= 20 && c.loyalty <= 100, `sadakat: ${c.loyalty}`);
    // Başlık/uzmanlık eşleşir (aday o bakanlık için üretilmiş)
    assert.ok(
      M.MINISTRIES.some(
        (m) => m.domain === c.expertise && c.id.startsWith(`c-${m.id}-`),
      ),
      `uzmanlık/ kimlik uyumsuz: ${c.id}`,
    );
  }
});

test("aday listesi her bakanlıkta en az4 ve atananlar elenir", () => {
  const state = baseState();
  M.ensurePool(state, seeded(7));

  for (const ministry of M.MINISTRIES) {
    const list = M.candidatesFor(state, ministry.id);
    assert.ok(
      list.length >= M.POOL_PER_MINISTRY,
      `${ministry.id}: ${list.length} aday`,
    );
    const ids = list.map((c) => c.id);
    assert.equal(new Set(ids).size, ids.length, "aday tekrar ediyor");
  }

  // Bir aday atanınca kendi listesinden çıkar
  const target = M.MINISTRIES[0];
  const first = M.candidatesFor(state, target.id)[0];
  assert.equal(M.appoint(state, target.id, first.id).ok, true);
  const after = M.candidatesFor(state, target.id).map((c) => c.id);
  assert.ok(!after.includes(first.id), "atanan aday listede kalmamalı");

  // Boşta kalmayan aday başka bakanlığa sunulmaz
  const other = M.MINISTRIES[1];
  assert.ok(
    !M.candidatesFor(state, other.id).some((c) => c.id === first.id),
    "görevdeki aday başka bakanlığa sunulmamalı",
  );
});

test("atama geçmişi kaydeder, yerine yenisi gelince kayıt düşer", () => {
  const state = baseState({ day: 5 });
  M.ensurePool(state, seeded(3));
  const ministry = M.MINISTRIES[6]; // hazine
  const [a, b] = M.candidatesFor(state, ministry.id);

  const r1 = M.appoint(state, ministry.id, a.id);
  assert.equal(r1.ok, true);
  assert.equal(M.ministerOf(state, ministry.id), a.id);
  assert.equal(state.ministerHistory.length, 1);
  assert.equal(state.ministerHistory[0].type, "appoint");
  assert.equal(state.ministerHistory[0].day, 5);
  assert.equal(state.ministerHistory[0].ministryId, ministry.id);
  assert.equal(state.ministerHistory[0].name, `${a.firstName} ${a.lastName}`);

  // Aynı bakanlığa ikinci atama → önceki düşer, geçmişe yeni kayıt gelir
  const r2 = M.appoint(state, ministry.id, b.id);
  assert.equal(r2.ok, true);
  assert.equal(r2.replaced, a.id);
  assert.equal(M.ministerOf(state, ministry.id), b.id);
  assert.equal(state.ministerHistory.length, 2);
  assert.equal(state.ministerHistory[0].type, "appoint");
  assert.equal(state.ministerHistory[0].replaced, a.id);

  // Görevden alma
  const d = M.dismiss(state, ministry.id);
  assert.equal(d.ok, true);
  assert.equal(M.ministerOf(state, ministry.id), null);
  assert.equal(state.ministerHistory[0].type, "dismiss");
  assert.equal(state.ministerHistory[0].candidateId, b.id);
  assert.equal(d.name, `${b.firstName} ${b.lastName}`);
  assert.equal(M.dismiss(state, ministry.id).ok, false); // tekrar reddedilir
});

test("aynı aday yalnız bir bakanlıkta görev yapar", () => {
  const state = baseState();
  M.ensurePool(state, seeded(11));
  const [m1, m2] = M.MINISTRIES;
  const candidate = M.candidatesFor(state, m1.id)[0];

  assert.equal(M.appoint(state, m1.id, candidate.id).ok, true);
  assert.equal(M.ministryOf(state, candidate.id), m1.id);

  // Başka bakanlığa atanınca önceki görevinden alınır
  const moved = M.appoint(state, m2.id, candidate.id);
  assert.equal(moved.ok, true);
  assert.equal(moved.previous, m1.id);
  assert.equal(M.ministerOf(state, m1.id), null, "eski bakanlık boşalmalı");
  assert.equal(M.ministerOf(state, m2.id), candidate.id);

  // Havuzda aynı kimlik iki kez atanamaz
  const appointedIds = Object.values(state.cabinet.appointed);
  assert.equal(new Set(appointedIds).size, appointedIds.length);
});

test("normalizeState eksik alanları tamamlar, bozuk atamaları temizler", () => {
  const state = {
    cabinet: {
      pool: [],
      appointed: {
        icisleri: "olmayan-id",
        saglik: null,
        bozukBakanlik: "x",
      },
    },
    ministerHistory: "bozuk",
    cabinetProposals: null,
  };
  M.normalizeState(state, seeded(5));

  assert.ok(
    state.cabinet.pool.length >= M.MINISTRIES.length * M.POOL_PER_MINISTRY,
  );
  assert.deepEqual(
    plain(state.cabinet.appointed),
    {},
    "geçersiz atamalar atılmalı",
  );
  assert.deepEqual(plain(state.ministerHistory), []);
  assert.deepEqual(plain(state.cabinetProposals), []);

  // Havuz tamamlandıktan sonra geçerli atama korunur
  const valid = state.cabinet.pool[0];
  state.cabinet.appointed.icisleri = valid.id;
  state.cabinet.appointed.saglik = valid.id; // aynı aday iki kez → ikincisi düşer
  M.normalizeState(state, seeded(5));
  assert.equal(state.cabinet.appointed.icisleri, valid.id);
  assert.ok(!("saglik" in state.cabinet.appointed), "çift atama temizlenmeli");

  // Geçmiş sınırı korunur
  state.ministerHistory = Array.from({ length: 200 }, (_, i) => ({
    type: "appoint",
    day: i,
  }));
  M.normalizeState(state, seeded(5));
  assert.equal(state.ministerHistory.length, M.HISTORY_LIMIT);
});

test("advanceDaily günlük rapor, performans kayması ve öneri üretir", () => {
  const state = baseState({ day: 3, money: 60000 });
  M.ensurePool(state, seeded(21));

  // Önce tüm bakanları atayalım
  for (const ministry of M.MINISTRIES) {
    const candidate = M.candidatesFor(state, ministry.id)[0];
    assert.equal(M.appoint(state, ministry.id, candidate.id).ok, true);
  }

  const before = M.cabinet(state).map(({ candidate }) => ({
    ability: candidate.ability,
    popularity: candidate.popularity,
  }));

  // Günlük döngü: raporlar oluşur, performans kayar, öneri eninde sonunda gelir
  let proposals = [];
  for (let i = 0; i < 400 && proposals.length === 0; i += 1) {
    state.day += 1;
    const outcome = M.advanceDaily(state, seeded(1000 + i));
    proposals = outcome.proposals;
  }

  // Rapor: her atanan bakan için günlük kayıt var
  for (const { candidate } of M.cabinet(state)) {
    assert.ok(candidate.lastReport, "günlük rapor eksik");
    assert.equal(candidate.lastReport.day, state.day);
    assert.ok(
      candidate.lastReport.kind === "ok" ||
        candidate.lastReport.kind === "problem",
      `geçersiz rapor türü: ${candidate.lastReport.kind}`,
    );
    assert.ok(Number.isFinite(candidate.lastReport.score));
  }

  // Performans zamanla değişir (başarı → itibar artar, başarısız → düşer)
  const after = M.cabinet(state).map(({ candidate }) => ({
    ability: candidate.ability,
    popularity: candidate.popularity,
  }));
  assert.ok(
    after.some((entry, i) => entry.popularity !== before[i].popularity),
    "itibar hiç değişmedi",
  );

  // Öneri: bekleyen kayıt, geçerli yapı
  assert.ok(proposals.length >= 1, "öneri üretilmedi");
  const proposal = proposals[0];
  assert.equal(proposal.status, "pending");
  assert.ok(M.PROPOSAL_KINDS.some((k) => k.kind === proposal.kind));
  assert.ok(proposal.cost > 0);
  assert.ok(Object.keys(proposal.benefit).length > 0);
  assert.ok(proposal.name && proposal.ministryId);
  assert.ok(
    M.pendingProposals(state).some((entry) => entry.id === proposal.id),
    "bekleyen listede olmalı",
  );
});

test("öneri onayı maliyeti düşer faydayı uygular; red etkisiz bırakır", () => {
  const state = baseState({ day: 9, money: 5000, stability: 50, science: 10 });
  M.ensurePool(state, seeded(31));

  // Doğrudan öneri enjekte et (havuz yolu yerine yapı doğruluğu sınanır)
  state.cabinetProposals = [
    {
      id: "p-test-1",
      day: 9,
      ministryId: "hazine",
      candidateId: "x",
      name: "Deney Örnek",
      kind: "project",
      cost: 1200,
      benefit: { stability: 4 },
      status: "pending",
    },
    {
      id: "p-test-2",
      day: 9,
      ministryId: "egitim",
      candidateId: "y",
      name: "Deney İkinci",
      kind: "reform",
      cost: 900,
      benefit: { science: 18 },
      status: "pending",
    },
  ];

  const approved = M.approveProposal(state, "p-test-1");
  assert.equal(approved.ok, true);
  assert.equal(state.money, 3800);
  assert.equal(state.stability, 54);
  assert.equal(state.cabinetProposals[0].status, "approved");
  assert.equal(state.cabinetProposals[0].resolvedDay, 9);
  // İkinci kez reddedilir
  assert.equal(M.approveProposal(state, "p-test-1").ok, false);

  const rejected = M.rejectProposal(state, "p-test-2");
  assert.equal(rejected.ok, true);
  assert.equal(state.cabinetProposals[1].status, "rejected");
  assert.equal(state.science, 10, "ret bilimi değiştirmemeli");

  // Hazine yetersizse onaylanmaz
  state.money = 100;
  state.cabinetProposals.push({
    id: "p-test-3",
    day: 9,
    ministryId: "sanayi",
    candidateId: "z",
    name: "Pahalı",
    kind: "reform",
    cost: 5000,
    benefit: { science: 5 },
    status: "pending",
  });
  const poor = M.approveProposal(state, "p-test-3");
  assert.equal(poor.ok, false);
  assert.equal(poor.error, "money");
  assert.equal(state.cabinetProposals[2].status, "pending");
  assert.equal(state.money, 100);

  // Bekleyenler yalnız pending döner
  const pending = M.pendingProposals(state).map((entry) => entry.id);
  assert.deepEqual(plain(pending), ["p-test-3"]);
  assert.equal(M.approveProposal(state, "yok-boyle-bir-id").ok, false);
});

test("STATE_KEYS bakanlık alanlarını içerir ve startGame ile eşleşir", () => {
  const saveSource = readProjectFile("src/core/save-validation.js");
  const keysBlock = saveSource.slice(
    saveSource.indexOf("const STATE_KEYS"),
    saveSource.indexOf("const STATE_KEYS") + 3000,
  );
  for (const key of ["cabinet", "ministerHistory", "cabinetProposals"])
    assert.match(keysBlock, new RegExp(`"${key}"`), `STATE_KEYS.${key} eksik`);

  const gameSource = readProjectFile("src/app/actions.js");
  assert.match(
    gameSource,
    /cabinet:\s*\{\s*pool:\s*\[\],\s*appointed:\s*\{\},\s*factionGainDay:\s*\{\},\s*proposalGain:\s*\{\s*money:\s*0,\s*science:\s*0\s*\},?\s*\}/,
  );
  assert.match(gameSource, /ministerHistory:\s*\[\]/);
  assert.match(gameSource, /cabinetProposals:\s*\[\]/);
  // Yükleme akışı bakanlık normalizasyonunu çağırır
  assert.match(gameSource, /ministers\.normalizeState\(state\)/);
});

test("i18n bakanlık ve aday anahtarları TR/EN eksiksiz", () => {
  const required = [
    "ministry.label",
    "ministry.title",
    "ministry.appoint",
    "ministry.dismiss",
    "ministry.candidates",
    "ministry.noCandidates",
    "ministry.empty",
    "ministry.historyTitle",
    "ministry.historyEmpty",
    "ministry.appointedToast",
    "ministry.dismissedToast",
    "cand.age",
    "cand.gender.m",
    "cand.gender.f",
    "cand.education.lisans",
    "cand.education.yuksekLisans",
    "cand.education.doktora",
    "cand.profession",
    "cand.expertise",
    "cand.experience",
    "cand.years",
    "cand.ability",
    "cand.popularity",
    "cand.loyalty",
  ];
  for (const key of required)
    for (const lang of ["tr", "en"])
      assert.ok(data.i18n.DICT[lang][key], `${lang}.${key} eksik`);

  // Toast yer tutucusu her iki dilde de var
  assert.match(data.i18n.DICT.tr["ministry.appointedToast"], /\{n\}/);
  assert.match(data.i18n.DICT.en["ministry.dismissedToast"], /\{n\}/);
});

test("0.20.0: en çok 3 öneri bekler, 20 gün içinde karar verilmeyen düşer", () => {
  const state = baseState({ day: 3, money: 60000 });
  M.ensurePool(state, seeded(21));
  for (const ministry of M.MINISTRIES) {
    const candidate = M.candidatesFor(state, ministry.id)[0];
    M.appoint(state, ministry.id, candidate.id);
  }
  let maxPending = 0;
  for (let i = 0; i < 300; i += 1) {
    state.day += 1;
    M.advanceDaily(state, seeded(500 + i));
    maxPending = Math.max(maxPending, M.pendingProposals(state).length);
    for (const p of M.pendingProposals(state))
      assert.ok(
        state.day - p.day < M.PROPOSAL_DAYS,
        "süresi dolan öneri bekliyor",
      );
  }
  assert.ok(maxPending >= 1);
  assert.ok(maxPending <= M.PROPOSAL_MAX_PENDING);
  assert.ok(state.cabinetProposals.some((p) => p.status === "expired"));
});

// 0.73.0 — öneri bedelinin tabanı ve tavanı fiyat ölçeğiyle; kalıcı
// çarpan katkısı azalan ve en çok +%30.
function proposalState(over = {}) {
  const state = baseState({ day: 40, money: 0, ...over });
  state.multipliers = { money: 1, food: 1, science: 1 };
  M.ensurePool(state, seeded(77));
  const candidate = M.candidatesFor(state, "sanayi")[0];
  M.appoint(state, "sanayi", candidate.id);
  return state;
}

test("öneri bedelinin tabanı ve tavanı price() ile ölçeklenir", () => {
  data.config.setIncomeProvider(() => 600); // ölçek ×10
  try {
    const low = proposalState({ money: 0 });
    // rng 0,001: öneri çıkar, tür "project", pay %10.
    M.advanceDaily(low, () => 0.001);
    const cheap = M.pendingProposals(low)[0];
    assert.equal(cheap.kind, "project");
    assert.equal(cheap.cost, 2000, "taban price(200)");

    const high = proposalState({ money: 1e9 });
    M.advanceDaily(high, () => 0.001);
    assert.equal(M.pendingProposals(high)[0].cost, 26000, "tavan price(2600)");

    const mid = proposalState({ money: 100000 });
    M.advanceDaily(mid, () => 0.001);
    assert.equal(M.pendingProposals(mid)[0].cost, 10010, "hazinenin %10,01'i");
  } finally {
    data.config.setIncomeProvider(null);
  }
});

function incomeProposal(id, pct, key = "incomePct") {
  return {
    id,
    day: 40,
    ministryId: "hazine",
    candidateId: "x",
    name: "Deney",
    kind: "reform",
    cost: 0,
    benefit: { [key]: pct },
    status: "pending",
  };
}

// 0.0.0-a26 — madde 76: tavan %30'dan %20'ye indi.
test("öneri çarpan katkısı azalan ve tavanlı (+%20)", () => {
  const state = proposalState({ money: 1000 });
  state.multipliers.money = 1.5; // araştırmadan gelen pay korunur
  assert.equal(M.PROPOSAL_GAIN_CAP, 0.2);
  assert.deepEqual(plain(M.proposalGain(state)), { money: 0, science: 0 });

  state.cabinetProposals = [incomeProposal("a", 2)];
  const first = M.approveProposal(state, "a");
  assert.equal(first.ok, true);
  assert.equal(first.applied.incomePct, 2, "ilk onay yazılı yüzdeyi verir");
  assert.ok(Math.abs(state.multipliers.money - 1.5 * 1.02) < 1e-9);
  assert.ok(Math.abs(M.proposalGain(state).money - 0.02) < 1e-9);

  // Katkı arttıkça aynı öneri daha az ekler.
  const before = M.effectivePct(state, "incomePct", 3);
  assert.ok(Math.abs(before - 3 * (1 - 0.02 / 0.2)) < 1e-9);
  let last = Infinity;
  for (let i = 0; i < 400; i += 1) {
    state.cabinetProposals = [incomeProposal(`b${i}`, 3)];
    const out = M.approveProposal(state, `b${i}`);
    assert.equal(out.ok, true);
    assert.ok(out.applied.incomePct <= last + 1e-9);
    last = out.applied.incomePct;
  }
  const gain = M.proposalGain(state).money;
  assert.ok(gain <= 0.2 + 1e-12 && gain > 0.19, String(gain));
  assert.ok(state.multipliers.money / 1.5 <= 1.2 + 1e-9);
  assert.ok(M.proposalRoom(state).money < 1);
  // Bilim payı ayrı sayılır.
  assert.equal(M.proposalGain(state).science, 0);
  assert.equal(M.effectivePct(state, "sciencePct", 3), 3);
});

test("eski kayıt: birikmiş katkı mevcut çarpandan hesaplanır, çarpan korunur", () => {
  const state = baseState({ day: 400, money: 1000 });
  state.multipliers = { money: 1.12, food: 1, science: 2.5 };
  delete state.cabinet.proposalGain;
  M.normalizeState(state, seeded(5));
  assert.ok(Math.abs(state.cabinet.proposalGain.money - 0.12) < 1e-9);
  // 0.0.0-a26 — madde 76: tavan %20.
  assert.equal(state.cabinet.proposalGain.science, 0.2, "tavanda kırpılır");
  assert.equal(state.multipliers.money, 1.12);
  assert.equal(state.multipliers.science, 2.5);
  // Tavanı geçmiş bilim çarpanına yeni öneri bir şey eklemez.
  state.cabinetProposals = [incomeProposal("s", 3, "sciencePct")];
  const out = M.approveProposal(state, "s");
  assert.equal(out.ok, true);
  assert.equal(out.applied.sciencePct, 0);
  assert.equal(state.multipliers.science, 2.5);
  // Bozuk değerler onarılır.
  state.cabinet.proposalGain = { money: "x", science: 9 };
  state.cabinet.factionGainDay = { tarim: 999, savunma: -3, yok: 5, sanayi: 7 };
  M.normalizeState(state, seeded(5));
  assert.deepEqual(plain(state.cabinet.proposalGain), {
    money: 0,
    science: 0.2,
  });
  assert.deepEqual(plain(state.cabinet.factionGainDay), {
    tarim: 400,
    sanayi: 7,
  });
});

test("i18n: hizip bekleme ve öneri tavanı metinleri TR/EN", () => {
  for (const key of ["ministry.factionWait", "benefit.room", "benefit.capped"])
    for (const lang of ["tr", "en"])
      assert.ok(data.i18n.DICT[lang][key], `${lang}.${key} eksik`);
  assert.match(data.i18n.DICT.tr["ministry.factionWait"], /\{d\}/);
  assert.match(data.i18n.DICT.en["benefit.room"], /\{n\}/);
});
