"use strict";

// 0.0.0-a18 — aşama 18: sabotajın bedeli ve hasarı hedefin gelirine oranlı,
// bildirim gerçek tutarı yazar; din görevlisi uyum 0'da gönderilemez, havuz
// oyunun tohumuyla kurulur ve yılda iki aday değişir, aynı ülkeye 60 günde
// bir ve tekrar eden gönderim kazancı böler; uyum 65+ ayda +1 istikrar.

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "../..");
const dataFiles = [
  "src/data/countries.js",
  "src/core/i18n.js",
  "src/data/world.js",
  "src/core/world-military.js",
  "src/core/war.js",
  "src/core/diplomacy.js",
  "src/core/faith.js",
  "src/core/espionage.js",
  "src/core/mines.js",
];

function loadData() {
  const context = vm.createContext({});
  for (const file of dataFiles) {
    vm.runInContext(fs.readFileSync(path.join(root, file), "utf8"), context, {
      filename: file,
    });
  }
  return context.YeniUfuklarData;
}

const data = loadData();
const E = data.espionage;
const F = data.faith;
const plain = (v) => JSON.parse(JSON.stringify(v));
const PLAYABLE = [
  "turkiye",
  "abd",
  "almanya",
  "brezilya",
  "hindistan",
  "japonya",
];

function sabState(over = {}) {
  return {
    day: 10,
    countryId: "turkiye",
    money: 100000,
    tech: 5,
    stability: 60,
    ended: false,
    intel: {},
    rivals: [
      { id: "almanya", money: 5000, industry: 4, power: 2, tech: 5 },
      { id: "japonya", money: 300, industry: 1, power: 1, tech: 5 },
    ],
    diplomacy: [
      { countryId: "almanya", relation: 50 },
      { countryId: "japonya", relation: 50 },
    ],
    ...over,
  };
}

function faithState(countryId = "turkiye", over = {}) {
  return {
    day: 1,
    countryId,
    money: 1e9,
    stability: 60,
    ended: false,
    faith: { seed: 1234 },
    diplomacy: PLAYABLE.filter((id) => id !== countryId).map((id) => ({
      countryId: id,
      relation: 40,
    })),
    wars: [],
    ...over,
  };
}

// ---- Sabotaj -----------------------------------------------------------------

test("sabotaj bedeli hedefin 3 günlük geliri, tavan hasarı kısarsa bedel düşer", () => {
  const st = sabState();
  // Almanya: 20 + 4 × 13 = 72/gün → 3 gün = 216.
  assert.equal(E.sabotageCost(st, "almanya"), 216);
  assert.deepEqual(plain(E.sabotageDamageRange(st, "almanya")), {
    min: 144,
    max: 360,
  });
  // Japonya: 33/gün ama hazinesi 300 → hasar en çok %12 = 36.
  const r = E.sabotageDamageRange(st, "japonya");
  assert.equal(r.max, 36);
  assert.equal(r.min, 36);
  // 3 × 36 / 3,5 = 31 → en az 60.
  assert.equal(E.sabotageCost(st, "japonya"), 60);
});

test("başarılı sabotajın hasarı 2–5 günlük gelir, hazinenin %12'sini geçmez", () => {
  for (const roll of [0, 0.5, 0.999]) {
    const st = sabState();
    E.startSabotage(st, "almanya");
    st.day += E.SAB_DURATION;
    const seq = [0.01, 0.99, roll, 0];
    let i = 0;
    const [out] = E.resolveSabotage(st, () => seq[i++] ?? 0.5);
    assert.equal(out.success, true);
    const loss = out.damage.loss;
    assert.ok(loss >= 144 - 1e-9 && loss <= 360 + 1e-9, `kayıp ${loss}`);
    assert.ok(loss <= 5000 * E.SAB_TREASURY_SHARE + 1e-9);
    assert.equal(st.rivals[0].money, 5000 - loss);
  }
});

test("beklenen hasar bedelin %50–100'ü (başarı şansıyla)", () => {
  const st = sabState();
  const c = E.sabotageChances(st, "almanya");
  const r = E.sabotageDamageRange(st, "almanya");
  const ratio =
    (c.success * (r.min + r.max)) / 2 / E.sabotageCost(st, "almanya");
  assert.ok(ratio >= 0.5 && ratio <= 1, `oran ${ratio}`);
});

test("sabotaj bildirimi kaybı formatMoney ile bir kez yazar (ölçeklemez)", () => {
  data.i18n.setMoneyFormatter((v) => `₺${Math.round(v)}`);
  data.i18n.setPriceScale(() => 225);
  try {
    const st = sabState();
    E.startSabotage(st, "almanya");
    st.day += E.SAB_DURATION;
    const seq = [0.01, 0.99, 0, 0];
    let i = 0;
    const [out] = E.resolveSabotage(st, () => seq[i++] ?? 0.5);
    assert.equal(out.damage.loss, 144);
    assert.match(out.detail, /₺144 /);
    assert.doesNotMatch(out.detail, /₺32400/);
    assert.doesNotMatch(out.detail, /¤/);
    // Para yetmezse hata metni gerçek bedeli yazar.
    const poor = sabState({ money: 10 });
    const err = E.startSabotage(poor, "almanya").error;
    assert.match(err, /₺216/);
    assert.doesNotMatch(err, /¤/);
  } finally {
    data.i18n.setMoneyFormatter(null);
    data.i18n.setPriceScale(null);
  }
});

// ---- Din görevlisi -------------------------------------------------------------

test("hedefte o dinden topluluk yoksa (uyum 0) görevli gönderilemez", () => {
  const st = faithState("turkiye");
  F.ensure(st);
  st.faith.pool.push({
    id: "cleric-x",
    name: "Haham Miriam",
    religion: "Yahudi",
    skill: 95,
    cost: F.SEND_COST,
  });
  const s = F.suitability(st, "cleric-x", "japonya");
  assert.equal(s.match, 0);
  assert.equal(s.community, false);
  assert.ok(s.score >= F.MIN_SUITABILITY, "puan eşiği geçse bile");
  const gate = F.canSend(st, "cleric-x", "japonya");
  assert.equal(gate.ok, false);
  assert.equal(gate.error, "no-community");
  const res = F.send(st, "cleric-x", "japonya", { approved: true });
  assert.equal(res.ok, false);
});

test("her oynanabilir ülkenin havuzunda her hedefin baskın dininden görevli var", () => {
  for (const id of PLAYABLE) {
    for (const seed of [1, 2, 777]) {
      const st = faithState(id, { faith: { seed } });
      F.ensure(st);
      assert.equal(st.faith.pool.length, F.POOL_SIZE);
      for (const d of st.diplomacy) {
        const dom = F.religionOf(d.countryId).dominant;
        assert.ok(
          st.faith.pool.some((e) => e.religion === dom),
          `${id} (tohum ${seed}) → ${d.countryId}: ${dom}`,
        );
        assert.ok(
          st.faith.pool.some((e) => F.canSend(st, e.id, d.countryId).ok),
          `${id} → ${d.countryId} için gönderilebilir görevli`,
        );
      }
      const own = F.religionOf(id).dominant;
      assert.equal(st.faith.pool[0].religion, own, "ilk aday yerel");
      assert.equal(new Set(st.faith.pool.map((e) => e.name)).size, 5);
    }
  }
});

test("havuz oyunun tohumuyla kurulur: aynı tohum aynı, başka tohum başka havuz", () => {
  const a = faithState("abd", { faith: { seed: 5 } });
  const b = faithState("abd", { faith: { seed: 5 } });
  const c = faithState("abd", { faith: { seed: 6 } });
  for (const s of [a, b, c]) F.ensure(s);
  assert.deepEqual(plain(a.faith.pool), plain(b.faith.pool));
  assert.notDeepEqual(plain(a.faith.pool), plain(c.faith.pool));
  // Tohum yoksa yeni oyunda rastgele tohum alınır.
  const fresh = faithState("abd", { faith: null });
  F.ensure(fresh);
  assert.ok(Number.isInteger(fresh.faith.seed) && fresh.faith.seed >= 0);
  assert.equal(fresh.faith.poolYear, 0);
});

test("yıl dönümünde havuzun iki adayı değişir, kapsama korunur", () => {
  const st = faithState("turkiye");
  F.ensure(st);
  const first = st.faith.pool.map((e) => `${e.name}/${e.religion}/${e.skill}`);
  st.day = 365;
  assert.deepEqual(plain(F.tickDaily(st, () => 0.5).joined), []);
  st.day = 366;
  const out = F.tickDaily(st, () => 0.5);
  assert.equal(out.joined.length, F.POOL_SWAP);
  const now = st.faith.pool.map((e) => `${e.name}/${e.religion}/${e.skill}`);
  assert.equal(now.filter((x) => !first.includes(x)).length, F.POOL_SWAP);
  assert.equal(st.faith.poolYear, 1);
  assert.equal(new Set(st.faith.pool.map((e) => e.id)).size, F.POOL_SIZE);
  assert.equal(new Set(st.faith.pool.map((e) => e.name)).size, F.POOL_SIZE);
  for (const r of F.requiredReligions(st))
    assert.ok(
      st.faith.pool.some((e) => e.religion === r),
      `kapsama: ${r}`,
    );
  // Aynı yıl içinde ikinci kez değişmez; bir sonraki yıl yine değişir.
  st.day = 367;
  assert.deepEqual(plain(F.tickDaily(st, () => 0.5).joined), []);
  st.day = 731;
  assert.equal(F.tickDaily(st, () => 0.5).joined.length, F.POOL_SWAP);
});

test("eski kayıt: havuz korunur, ilk yıl dönümünde yenilenir; günlük kurulur", () => {
  const oldPool = [
    {
      id: "cleric-1",
      name: "Hoca Selim",
      religion: "İslam",
      skill: 61,
      cost: 120,
    },
    {
      id: "cleric-2",
      name: "Hafız Ömer",
      religion: "İslam",
      skill: 79,
      cost: 120,
    },
    {
      id: "cleric-3",
      name: "Peder Marko",
      religion: "Hristiyan",
      skill: 48,
      cost: 120,
    },
    {
      id: "cleric-4",
      name: "Haham Miriam",
      religion: "Yahudi",
      skill: 87,
      cost: 120,
    },
    {
      id: "cleric-5",
      name: "Pandit Raghav",
      religion: "Hindu",
      skill: 88,
      cost: 120,
    },
  ];
  const st = faithState("turkiye", {
    day: 400,
    faith: {
      religion: "İslam",
      culture: "x",
      tolerance: 55,
      harmony: 52,
      pool: plain(oldPool),
      envoyDay: 390,
      sentCount: 9,
      sentLog: { abd: 390, almanya: 10 },
    },
  });
  F.normalizeState(st);
  assert.deepEqual(plain(st.faith.pool), oldPool, "havuz aynen korundu");
  assert.ok(Number.isInteger(st.faith.seed));
  assert.equal(st.faith.poolYear, 1, "400. gün ikinci yıl");
  assert.deepEqual(plain(st.faith.sentDays), { abd: [390] }, "eski gün");
  // Son 365 gündeki görevli kazancı böler.
  const islam = st.faith.pool[0].id;
  assert.equal(F.recentSends(st, "abd"), 1);
  st.day = 450;
  const fx = F.preview(st, islam, "abd");
  assert.equal(fx.gain, Math.round(fx.base / 2));
  // 730. gün aynı, 731. günde yenilenir.
  st.day = 730;
  assert.deepEqual(plain(F.tickDaily(st, () => 0.5).joined), []);
  st.day = 731;
  assert.equal(F.tickDaily(st, () => 0.5).joined.length, F.POOL_SWAP);
  // Bozuk alanlar düzelir.
  const bad = faithState("turkiye", {
    day: 50,
    faith: { seed: -3, poolYear: 9, sentDays: { abd: ["x", 20, 45], de: 4 } },
  });
  F.normalizeState(bad);
  assert.ok(Number.isInteger(bad.faith.seed) && bad.faith.seed >= 0);
  assert.equal(bad.faith.poolYear, 0);
  assert.deepEqual(plain(bad.faith.sentDays), { abd: [20, 45] });
});

test("aynı ülkeye 60 günde bir; tekrar eden gönderim kazancı böler", () => {
  assert.equal(F.COOLDOWN_DAYS, 60);
  const st = faithState("turkiye");
  F.ensure(st);
  const e = st.faith.pool.find((x) => F.canSend(st, x.id, "abd").ok);
  const first = F.preview(st, e.id, "abd");
  assert.equal(first.repeat, 0);
  assert.ok(first.gain >= 1 && first.gain <= F.GAIN_MAX);
  const r1 = F.send(st, e.id, "abd", { approved: true });
  assert.equal(r1.gain, first.gain, "pencerenin yazdığı kazanç");
  assert.equal(r1.cost, first.cost);
  st.day += 59;
  assert.equal(F.canSend(st, e.id, "abd").error, "cooldown");
  st.day += 1;
  const second = F.preview(st, e.id, "abd");
  assert.equal(second.repeat, 1);
  assert.equal(second.gain, Math.round(second.base / 2));
  F.send(st, e.id, "abd", { approved: true });
  // 365 gün sonra eski gönderimler sayılmaz.
  st.day += 365;
  assert.equal(F.preview(st, e.id, "abd").repeat, 0);
});

test("1.100 günde her fırsatta gönderen oyuncu en çok +150 ilişki alır", () => {
  for (const id of PLAYABLE) {
    const st = faithState(id);
    F.ensure(st);
    let total = 0;
    for (let day = 1; day <= 1100; day += 1) {
      st.day = day;
      for (const d of st.diplomacy) {
        const e = st.faith.pool.find(
          (x) => F.canSend(st, x.id, d.countryId).ok,
        );
        if (!e) continue;
        const r = F.send(st, e.id, d.countryId, { approved: true });
        if (r.ok) total += r.gain;
        d.relation = 40; // tavana dayanmasın
      }
      F.tickDaily(st, () => 0.5);
    }
    assert.ok(total <= 150, `${id}: +${total}`);
    assert.ok(total >= 40, `${id}: görevli yine işe yarar (+${total})`);
  }
});

test("kültürel uyum 65+ iken ayda +1 istikrar", () => {
  const st = faithState("turkiye", { day: 30, stability: 95 });
  F.ensure(st);
  st.faith.harmony = 80;
  const out = F.tickDaily(st, () => 0.5);
  assert.ok(st.faith.harmony >= F.HARMONY_BONUS_AT);
  assert.equal(out.bonus, 1);
  assert.equal(st.stability, 96);
  st.day = 31;
  assert.equal(F.tickDaily(st, () => 0.5).bonus, 0);
  assert.equal(st.stability, 96);
  const low = faithState("turkiye", { day: 60, stability: 50 });
  F.ensure(low);
  low.faith.harmony = 50;
  assert.equal(F.tickDaily(low, () => 0.5).bonus, 0);
  assert.equal(low.stability, 50);
  const top = faithState("turkiye", { day: 90, stability: 100 });
  F.ensure(top);
  top.faith.harmony = 90;
  assert.equal(F.tickDaily(top, () => 0.5).bonus, 0, "100'ü aşmaz");
});

// ---- Kayıt (oyunun kendi kayıt hattıyla) ----------------------------------------

const { createSimulation } = require("../helpers/simulate.js");
const D = "globalThis.YeniUfuklarData";
const json = (sim, expr) => JSON.parse(sim.read(`JSON.stringify(${expr})`));

test("kayıt: tohum, havuz yılı ve gönderim günleri kayıttan aynen döner", () => {
  const { sim } = createSimulation({ countryId: "turkiye", days: 5 });
  sim.run(`state.money = 1e9; ${D}.faith.ensure(state);`);
  sim.run(
    `(() => { const f = ${D}.faith; const e = state.faith.pool.find((x) => f.canSend(state, x.id, "abd").ok); f.send(state, e.id, "abd", { approved: true }); })()`,
  );
  const before = json(sim, "state.faith");
  assert.ok(Number.isInteger(before.seed));
  const saved = JSON.parse(sim.read("buildSavePayload()"));
  sim.run(`applyLoadedGame(${JSON.stringify(saved)});`);
  const after = json(sim, "state.faith");
  assert.equal(after.seed, before.seed);
  assert.equal(after.poolYear, before.poolYear);
  assert.deepEqual(after.pool, before.pool);
  assert.deepEqual(after.sentDays, before.sentDays);
});

test("eski kayıt (tohumsuz havuz) açılır, havuz korunur, yıl dönümünde iki aday değişir", () => {
  const { sim } = createSimulation({ countryId: "turkiye", days: 300 });
  sim.run(
    `delete state.faith.seed; delete state.faith.poolYear; delete state.faith.sentDays; state.faith.sentLog = { abd: 290 };`,
  );
  const oldPool = json(sim, "state.faith.pool");
  const saved = JSON.parse(sim.read("buildSavePayload()"));
  sim.run(`applyLoadedGame(${JSON.stringify(saved)});`);
  assert.deepEqual(json(sim, "state.faith.pool"), oldPool, "havuz korundu");
  assert.ok(Number.isInteger(json(sim, "state.faith.seed")));
  assert.equal(json(sim, "state.faith.poolYear"), 0);
  assert.deepEqual(json(sim, "state.faith.sentDays"), { abd: [290] });
  // Yıl dönümü oyunun kendi gün akışıyla (advanceDay → faith.tickDaily).
  sim.run(
    "state.ended = false; state.paused = false; state.stability = 80; state.money = 1e9; state.day = 365; advanceDay();",
  );
  assert.equal(json(sim, "state.day"), 366);
  const now = json(sim, "state.faith.pool");
  const changed = now.filter(
    (e) => !oldPool.some((o) => o.name === e.name && o.skill === e.skill),
  );
  assert.equal(changed.length, 2, JSON.stringify(now));
  assert.equal(json(sim, "state.faith.poolYear"), 1);
  assert.ok(
    json(sim, "events").some((e) => /Görevli havuzu yenilendi/.test(e.detail)),
    "olay satırı",
  );
});
