"use strict";

// 0.30.0 — yeni özellikler, 2. paket: ülkeye özel görev zincirleri,
// diplomatik zirveler ve ittifak bloğu.

const test = require("node:test");
const assert = require("node:assert/strict");
const { createSimulation } = require("../helpers/simulate.js");

const D = "globalThis.YeniUfuklarData";
const json = (sim, expr) => JSON.parse(sim.read(`JSON.stringify(${expr})`));

test("0.30.0 · her ülkenin üç adımlı kendi görev zinciri var", () => {
  const { sim } = createSimulation({ days: 1 });
  const ids = json(sim, `Object.keys(${D}.quests.CHAINS)`);
  assert.deepEqual(ids.sort(), [
    "abd",
    "almanya",
    "brezilya",
    "hindistan",
    "japonya",
    "turkiye",
  ]);
  for (const id of ids) {
    const steps = json(sim, `${D}.quests.CHAINS.${id}.steps`);
    assert.equal(steps.length, 3, id);
    for (const s of steps) {
      assert.ok(sim.read(`${D}.quests.stepText(${JSON.stringify(s)}, "tr")`));
      assert.ok(sim.read(`${D}.quests.stepText(${JSON.stringify(s)}, "en")`));
    }
  }
});

test("0.30.0 · görev adımı tutulunca ödül verilir ve sonraki adım açılır", () => {
  const { sim } = createSimulation({ countryId: "turkiye", days: 1 });
  sim.run(`
    state.day = 30;
    state.quest = { step: 0, doneDays: [] };
    state.regions[0].buildings.power = 5;
  `);
  const moneyBefore = sim.read("state.multipliers.money");
  const done = json(sim, `${D}.quests.tick(state)`);
  assert.equal(done.index, 0);
  assert.equal(done.finished, false);
  assert.equal(sim.read("state.quest.step"), 1);
  assert.ok(sim.read("state.multipliers.money") > moneyBefore);
  // Aynı gün ikinci adım (enflasyon) tutulmadıysa ilerlemez.
  sim.run(`${D}.currency.inflationOf = () => 40;`);
  assert.equal(sim.read(`${D}.quests.tick(state)`), null);
  assert.equal(sim.read("state.quest.step"), 1);
  // Son adım: zincir biter, sonra tick bir şey döndürmez.
  sim.run(`
    ${D}.currency.inflationOf = () => 10;
    ${D}.quests.tick(state);
    state.regions[0].buildings.power = 12;
  `);
  const last = json(sim, `${D}.quests.tick(state)`);
  assert.equal(last.finished, true);
  assert.equal(sim.read(`${D}.quests.tick(state)`), null);
  const view = json(sim, `${D}.quests.view(state, "tr")`);
  assert.equal(view.finished, true);
  assert.ok(view.steps.every((s) => s.done));
});

test("0.30.0 · zirve ilişkisi 40+ en az iki ülkeyle toplanır, katılım ilişkiyi artırır", () => {
  const { sim } = createSimulation({ countryId: "turkiye", days: 1 });
  sim.run(`
    state.summits = { next: 200, held: 0, joined: 0, last: null };
    state.day = 210;
    state.diplomacy.forEach((d) => (d.relation = 20));
  `);
  // Davetli yok → zirve toplanmaz, sonraki tarih ileri atılır.
  assert.equal(sim.read(`${D}.summits.tick(state, () => 0)`), null);
  assert.ok(sim.read("state.summits.next") >= 360);
  sim.run(`
    state.day = state.summits.next;
    state.diplomacy[0].relation = 50;
    state.diplomacy[1].relation = 60;
  `);
  const offer = json(sim, `${D}.summits.tick(state, () => 0)`);
  assert.equal(offer.guests.length, 2);
  assert.ok(offer.cost >= 50);
  sim.run(
    `globalThis.__o = ${D}.summits.tick.length; globalThis.__offer = ${JSON.stringify(offer)}; globalThis.__offer.summit = ${D}.summits.SUMMITS.find((s) => s.id === "${offer.summit.id}");`,
  );
  const before = sim.read("state.diplomacy[0].relation");
  sim.run(`${D}.summits.join(state, globalThis.__offer);`);
  assert.equal(
    sim.read("state.diplomacy[0].relation"),
    before + offer.summit.gain,
  );
  assert.equal(sim.read("state.summits.joined"), 1);
  // Katılmamak ilişkiyi düşürür.
  const b2 = sim.read("state.diplomacy[1].relation");
  sim.run(`${D}.summits.skip(state, globalThis.__offer);`);
  assert.equal(
    sim.read("state.diplomacy[1].relation"),
    b2 - sim.read(`${D}.summits.SKIP_DROP`),
  );
  // Aynı zirve üst üste gelmez.
  sim.run("state.day = state.summits.next;");
  const second = json(sim, `${D}.summits.tick(state, () => 0)`);
  assert.notEqual(second.summit.id, offer.summit.id);
});

test("0.30.0 · iki müttefikle ittifak bloğu kurulur, ültimatom ihtimali yarıya iner", () => {
  const { sim } = createSimulation({ countryId: "turkiye", days: 1 });
  assert.equal(sim.read(`${D}.summits.threatFactor(state)`), 1);
  sim.run(
    "state.diplomacy[0].alliance = true; state.diplomacy[1].alliance = true;",
  );
  assert.equal(sim.read(`${D}.summits.hasBloc(state)`), true);
  assert.equal(sim.read(`${D}.summits.threatFactor(state)`), 0.5);
});

test("0.30.0 · oyun içinde zirve olay penceresiyle sorulur ve karar uygulanır", () => {
  const { sim } = createSimulation({ countryId: "turkiye", days: 1 });
  sim.run(`
    state.diplomacy.forEach((d) => (d.relation = 55));
    state.summits.next = state.day;
    state.nextEventDay = 99999;
    advanceDay();
  `);
  assert.equal(sim.read("Boolean(currentEvent)"), true);
  assert.equal(sim.read("currentChoices.length"), 2);
  const r0 = sim.read("state.diplomacy[0].relation");
  sim.run("resolveEvent(1);");
  assert.equal(sim.read("currentEvent"), null);
  assert.ok(sim.read("state.diplomacy[0].relation") < r0 + 0.5);
});

test("0.31.0 · kayıt kodunda dünya blokları farkla yazılır ve geri açılır", () => {
  const { sim } = createSimulation({ countryId: "turkiye", days: 120 });
  const r = json(
    sim,
    `(() => {
      const sc = ${D}.saveCode;
      const body = sc.trimNumbers({ version: 3, state });
      const packed = sc.packWorld(body);
      const back = sc.unpackWorld(JSON.parse(JSON.stringify(packed)));
      const keys = (o) => Object.keys(o).sort().join(",");
      let worst = 0;
      let keyDiff = 0;
      for (const blk of ["worldEcon", "worldMil"]) {
        const a = body.state[blk].countries;
        const b = back.state[blk].countries;
        if (keys(a) !== keys(b)) keyDiff++;
        for (const iso of Object.keys(a)) {
          if (keys(a[iso]) !== keys(b[iso])) keyDiff++;
          for (const [k, v] of Object.entries(a[iso])) {
            if (typeof v !== "number") {
              if (JSON.stringify(v) !== JSON.stringify(b[iso][k])) keyDiff++;
              continue;
            }
            const rel = v === 0 ? Math.abs(b[iso][k]) : Math.abs(b[iso][k] - v) / Math.abs(v);
            worst = Math.max(worst, rel);
          }
        }
      }
      return {
        packed: sc.isPacked(packed),
        before: JSON.stringify(body).length,
        after: JSON.stringify(packed).length,
        worst,
        keyDiff,
        oil: back.state.worldEcon.oilPrice === body.state.worldEcon.oilPrice,
      };
    })()`,
  );
  assert.equal(r.packed, true);
  assert.equal(r.keyDiff, 0);
  assert.ok(r.worst < 0.001, `en kötü sapma ${r.worst}`);
  assert.ok(r.oil);
  assert.ok(r.after < r.before * 0.85, `${r.after} / ${r.before}`);
});
