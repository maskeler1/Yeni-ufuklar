"use strict";

// FAZ C5 — Casusluk entegrasyonu birim testleri:
// zengin casus raporu (doğruluk · yanlış bilgi riski · güvenilirlik · tarih ·
// askerî derinlik), başarısızlığın diplomatik sonucu, C4 istihbarat köprüsü.

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "../..");
const dataFiles = [
  "src/core/i18n.js",
  "src/data/world.js",
  "src/core/world-military.js",
  "src/core/war.js",
  "src/core/espionage.js",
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
const E = data.espionage;
const W = data.war;

const plain = (value) => JSON.parse(JSON.stringify(value));

function seeded(seed = 7) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function freshState(overrides = {}) {
  return {
    day: 10,
    money: 1000,
    tech: 10,
    ended: false,
    rivals: [
      {
        id: "abd",
        shortName: "ABD",
        money: 5000,
        industry: 3,
        power: 2,
        labs: 1,
        tech: 4,
        science: 10,
        stability: 78,
      },
      {
        id: "almanya",
        shortName: "Almanya",
        money: 3000,
        industry: 5,
        power: 3,
        labs: 2,
        tech: 8,
        science: 20,
        stability: 72,
      },
    ],
    diplomacy: [
      { countryId: "abd", relation: 50 },
      { countryId: "almanya", relation: 40 },
    ],
    spyOps: [],
    intel: {},
    counterIntel: 0,
    military: null,
    worldMil: null,
    wars: [],
    warRecovery: {},
    ...overrides,
  };
}

const seq = (values) => {
  let i = 0;
  return () => values[i++];
};

// ---- Rapor kalitesi -------------------------------------------------------

test("reportAccuracy teknolojiyle artar ve0.45–0.95 arasında kalır", () => {
  const low = E.reportAccuracy(freshState({ tech: 0 }), "abd");
  const high = E.reportAccuracy(freshState({ tech: 60 }), "abd");
  assert.ok(low >= 0.45 && low <= 0.95, `düşük tech sınırı: ${low}`);
  assert.ok(high >= 0.45 && high <= 0.95, `yüksek tech sınırı: ${high}`);
  assert.ok(high > low, "teknoloji doğruluğu artırır");
});

test("disinfoRisk rakip teknoloji üstünlüğüyle artar ve sınırlı", () => {
  const vsWeak = E.disinfoRisk(freshState({ tech: 30 }), "abd"); // abd tech4
  const vsStrong = E.disinfoRisk(freshState({ tech: 0 }), "almanya"); // almanya tech8
  assert.ok(vsWeak >= 0.03 && vsWeak <= 0.4, `zayıf sınır: ${vsWeak}`);
  assert.ok(vsStrong >= 0.03 && vsStrong <= 0.4, `güçlü sınır: ${vsStrong}`);
  assert.ok(
    vsStrong > vsWeak,
    "rakip teknoloji üstünse yanlış bilgi riski artar",
  );
});

test("reportReliability ve reliabilityLabel tutarlı", () => {
  const good = E.reportReliability(0.9, 0.05);
  const bad = E.reportReliability(0.5, 0.4);
  assert.ok(good > bad, "yüksek doğruluk + düşük risk = yüksek güvenilirlik");
  assert.ok(good <= 1 && bad >= 0, "0-1 aralığında");
  assert.equal(E.reliabilityLabel(0.85), "high");
  assert.equal(E.reliabilityLabel(0.6), "medium");
  assert.equal(E.reliabilityLabel(0.3), "low");
});

// ---- Rapor içeriği --------------------------------------------------------

test("başarılı casus raporu mevcut alanları korur ve C5 alanlarını ekler", () => {
  const state = freshState();
  E.send(state, "abd");
  state.day = 15;
  const [won] = E.resolveDue(state, seq([0.1, 0.9]));
  assert.equal(won.success, true);
  assert.equal(won.caught, false);

  const rep = state.intel.abd;
  assert.ok(rep, "rapor kaydedildi");
  // Mevcut çekirdek alanlar DEĞİŞMEZ (data-schema bunları doğrular).
  assert.equal(rep.money, 5000);
  assert.equal(rep.industry, 3);
  assert.equal(rep.power, 2);
  assert.equal(rep.labs, 1);
  assert.equal(rep.tech, 4);
  assert.equal(rep.science, 10);
  // FAZ C5 alanları
  assert.equal(rep.day, 15, "tarih kayıtlı");
  assert.ok(rep.accuracy >= 0.45 && rep.accuracy <= 0.95, "doğruluk %");
  assert.ok(
    rep.disinfo >= 0.03 && rep.disinfo <= 0.4,
    "yanlış bilgi ihtimali %",
  );
  assert.ok(rep.reliability > 0 && rep.reliability <= 1, "güvenilirlik0-1");
  assert.ok(["high", "medium", "low"].includes(rep.reliabilityLabel), "etiket");
  assert.equal(rep.source, "spy");
  assert.equal(rep.accurate, true);
});

test("rapor askerî derinlik içerir (C3 kuvvetleri)", () => {
  const state = freshState();
  data.worldMil.ensure(state);
  data.worldMil.ensureWorld(state);
  E.send(state, "abd");
  state.day = 15;
  E.resolveDue(state, seq([0.1, 0.9]));
  const f = state.intel.abd.forces;
  assert.ok(f, "kuvvet kaydı var");
  for (const k of [
    "ground",
    "air",
    "navy",
    "tanks",
    "aircraft",
    "ships",
    "readiness",
    "morale",
    "defenseBudget",
    "techLevel",
  ]) {
    assert.ok(Number.isFinite(f[k]), `${k} sayısal`);
  }
  assert.ok(f.ground > 0 && f.air > 0, "kara/hava kuvveti var");
  // Gerçek dünya ordusundan geliyor (167 ülke kaydı).
  const usa = state.worldMil.countries.USA;
  assert.equal(f.ground, usa.ground, "kuvvet C3 kaydıyla eşleşiyor");
});

test("worldMil yoksa kuvvetler rakip verisinden türetilir (eski kayıt)", () => {
  const state = freshState(); // worldMil: null
  const f = E.forcesOf(state, "abd");
  assert.ok(f, "yedek kuvvet üretildi");
  assert.ok(f.ground > 0 && f.air > 0 && f.navy >= 0);
  assert.equal(f.techLevel, 4, "rakip tech seviyesi");
  assert.equal(E.forcesOf(state, "yok"), null);
});

test("isoOf hedefi ISO3'e eşler", () => {
  assert.equal(E.isoOf("abd"), "USA");
  assert.equal(E.isoOf("almanya"), "DEU");
  assert.equal(E.isoOf("turkiye"), "TUR");
  assert.equal(E.isoOf(null), null);
});

// ---- Başarısızlığın diplomatik sonucu -------------------------------------

test("yakalanma hedefle ilişkiyi düşürür ve diplomatik skandal yaratır", () => {
  const state = freshState();
  E.send(state, "abd");
  state.day = 15;
  const [caught] = E.resolveDue(state, seq([0.99, 0.1]));
  assert.equal(caught.success, false);
  assert.equal(caught.caught, true);
  assert.equal(caught.relationPenalty, E.RELATION_PENALTY, "hedef −20");
  assert.equal(caught.globalPenalty, E.SCANDAL_RELATION, "diğerleri −3");
  assert.ok(caught.detail.includes("skandal"), "olay detayında skandal var");
  assert.equal(state.intel.abd, undefined, "yakalanınca rapor yok");
});

test("kaçış (yakalanmadan başarısız) şüphe uyandırır", () => {
  const state = freshState();
  E.send(state, "abd");
  state.day = 15;
  const [escaped] = E.resolveDue(state, seq([0.99, 0.99]));
  assert.equal(escaped.success, false);
  assert.equal(escaped.caught, false);
  assert.equal(escaped.relationPenalty, E.FAIL_RELATION, "hedef −5");
  assert.equal(escaped.globalPenalty, 0, "skandal yok (ispatlanmadı)");
  assert.ok(escaped.detail.includes("şüphe"), "olay detayında şüphe var");
});

test("başarılı ve temiz dönüşte diplomatik ceza yok", () => {
  const state = freshState();
  E.send(state, "abd");
  state.day = 15;
  const [won] = E.resolveDue(state, seq([0.1, 0.9]));
  assert.equal(won.relationPenalty, 0);
  assert.equal(won.globalPenalty, 0);
});

test("advanceDay benzeri akışta cezalar ilişkiye uygulanır", () => {
  const state = freshState();
  E.send(state, "abd");
  state.day = 15;
  const [caught] = E.resolveDue(state, seq([0.99, 0.1]));
  // actions.js ile aynı mantık:
  const rel = state.diplomacy.find((d) => d.countryId === "abd");
  rel.relation = Math.max(0, rel.relation - caught.relationPenalty);
  if (caught.globalPenalty > 0) {
    for (const other of state.diplomacy) {
      if (other.countryId === caught.targetId) continue;
      other.relation = Math.max(0, other.relation - caught.globalPenalty);
    }
  }
  assert.equal(rel.relation, 30, "hedef50 −20 =30");
  const other = state.diplomacy.find((d) => d.countryId === "almanya");
  assert.equal(other.relation, 37, "tarafısız40 −3 =37");
});

// ---- C4 istihbarat köprüsü ------------------------------------------------

test("casus raporu savaş öncesi istihbaratın güvenini artırır", () => {
  const state = freshState();
  data.worldMil.ensure(state);
  data.worldMil.ensureWorld(state);

  const open = W.intel(state, "abd", seeded(4));
  assert.equal(open.hasSpyIntel, false);
  assert.ok(open.confidence < 0.6, "açık kaynak güveni sınırlı");

  E.send(state, "abd");
  state.day = 15;
  E.resolveDue(state, seq([0.1, 0.9]));

  const withSpy = W.intel(state, "abd", seeded(4));
  assert.equal(withSpy.hasSpyIntel, true);
  assert.equal(withSpy.source, "spy");
  assert.ok(
    withSpy.confidence > open.confidence,
    `güven arttı: ${open.confidence} → ${withSpy.confidence}`,
  );
  // Güven arttıkça tahmin bandı daralır.
  assert.ok(
    withSpy.high - withSpy.low < open.high - open.low,
    "belirsizlik daraldı",
  );
});

test("yanlış bilgi riski yüksek raporun savaş güvenini sınırlar", () => {
  const state = freshState();
  data.worldMil.ensure(state);
  data.worldMil.ensureWorld(state);
  E.send(state, "almanya"); // almanya tech8 > oyuncu tech10? hayır ama gap yine de
  state.day = 15;
  E.resolveDue(state, seq([0.1, 0.9]));
  const rep = state.intel.almanya;
  assert.ok(rep, "rapor var");

  const rep2 = { ...rep, disinfo: 0.4, accuracy: 0.5 };
  const state2 = freshState({ intel: { ...state.intel, almanya: rep2 } });
  data.worldMil.ensure(state2);
  data.worldMil.ensureWorld(state2);

  const lowQuality = W.intel(state2, "almanya", seeded(4));
  const state3 = freshState({ intel: { ...state.intel, almanya: rep } });
  data.worldMil.ensure(state3);
  data.worldMil.ensureWorld(state3);
  const goodQuality = W.intel(state3, "almanya", seeded(4));

  assert.ok(
    lowQuality.confidence < goodQuality.confidence,
    `düşük kalite güveni kısıtlıyor: ${lowQuality.confidence} < ${goodQuality.confidence}`,
  );
});

test("accuracy alanı olmayan eski casus raporu C4 köprüsünde çalışır", () => {
  const state = freshState({
    intel: {
      abd: {
        day: 5,
        money: 100,
        industry: 1,
        power: 1,
        labs: 1,
        tech: 1,
        science: 1,
      },
    },
  });
  data.worldMil.ensure(state);
  data.worldMil.ensureWorld(state);
  const rep = W.intel(state, "abd", seeded(9));
  assert.equal(rep.hasSpyIntel, true, "eski rapor tanındı");
  assert.ok(rep.confidence > 0.45, "eski rapor yine de güven artıyor");
  assert.ok(rep.confidence <= 0.95, "güven sınırlı");
});

test("kayıt normalizeState'i casusluk alanlarını bozmaz", () => {
  const state = freshState();
  E.normalizeState(state);
  assert.deepEqual(plain(state.intel), {});
  assert.deepEqual(plain(state.spyOps), []);
  assert.equal(state.counterIntel, 0);
  // Bozuk alanlar onarılır
  const dirty = { spyOps: "bozuk", intel: "bozuk", counterIntel: 99 };
  E.normalizeState(dirty);
  assert.deepEqual(plain(dirty.spyOps), []);
  assert.deepEqual(plain(dirty.intel), {});
  assert.equal(dirty.counterIntel, 0);
});

test("uzun koşu:500 gün casusluk döngüsü kararlı", () => {
  const state = freshState({ money: 100000 });
  const rng = seeded(31);
  for (let i = 0; i < 500; i++) {
    state.day += 1;
    if (E.canSend(state, "abd")) E.send(state, "abd");
    if (E.canSend(state, "almanya")) E.send(state, "almanya");
    for (const out of E.resolveDue(state, rng)) {
      const rel = state.diplomacy.find((d) => d.countryId === out.targetId);
      if (rel)
        rel.relation = Math.max(0, rel.relation - (out.relationPenalty || 0));
      if (out.globalPenalty > 0) {
        for (const other of state.diplomacy) {
          if (other.countryId === out.targetId) continue;
          other.relation = Math.max(0, other.relation - out.globalPenalty);
        }
      }
    }
    for (const rel of state.diplomacy) {
      assert.ok(rel.relation >= 0 && rel.relation <= 100, "ilişki sınırlı");
    }
    assert.ok(state.money >= 0, "hazine negatif değil");
    assert.ok(state.spyOps.length <= E.MAX_OPS, "işlem sınırı");
    for (const rep of Object.values(state.intel)) {
      assert.ok(
        rep.accuracy >= 0.45 && rep.accuracy <= 0.95,
        "doğruluk sınırlı",
      );
      assert.ok(rep.disinfo >= 0 && rep.disinfo <= 0.4, "risk sınırlı");
      assert.ok(
        rep.reliability >= 0 && rep.reliability <= 1,
        "güvenilirlik sınırlı",
      );
    }
  }
  assert.ok(state.day > 500, "günler ilerledi");
});
