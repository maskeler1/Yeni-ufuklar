"use strict";

// 0.0.0-a17 — aşama 17: kongre ve diplomasi sınırları (madde 15, 17, 48, 49;
// Ö12, Ö14, Ö19; V12).

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { createSimulation, root } = require("../helpers/simulate.js");

const json = (sim, expr) => JSON.parse(sim.read(`JSON.stringify(${expr})`));
const D = "globalThis.YeniUfuklarData";
const rel = (id) =>
  `state.diplomacy.find((d) => d.countryId === ${JSON.stringify(id)})`;

function game(options = {}) {
  const { sim } = createSimulation({
    countryId: "turkiye",
    days: 1,
    ...options,
  });
  return sim;
}
// Bütün liderler aynı tavırda, bütün ilişkiler aynı.
function world(sim, persona, relation) {
  sim.run(
    `${D}.congress.normalizeState(state); for (const r of state.rivals) r.personality = ${JSON.stringify(persona)}; for (const d of state.diplomacy) d.relation = ${relation}; state.rivalWars = { wars: [], lastEnd: -9999, mediations: [] };`,
  );
}

test("V12: oy olasılığı tavanı zorluğa bağlı (Kolay %90, Normal %85, Zor %75)", () => {
  for (const [difficulty, cap] of [
    ["easy", 0.9],
    ["normal", 0.85],
    ["hard", 0.75],
  ]) {
    const sim = game({ difficulty });
    world(sim, "tech", 100);
    const p = json(sim, `${D}.congress.voteChance(state, state.diplomacy[0])`);
    assert.equal(p, cap, difficulty);
  }
});

test("Ö12: saldırgan lider öteki kararı destekler ve karşı lobi yapar (en çok 2)", () => {
  const sim = game();
  world(sim, "aggressive", 100);
  const p = json(sim, `${D}.congress.voteChance(state, state.diplomacy[0])`);
  assert.ok(Math.abs(p - (0.85 - 0.25)) < 1e-9);
  // Kimse seninle oy vermez: 5 karşı oy + 2 lobi.
  const res = json(
    sim,
    `${D}.congress.vote(state, "serbest-ticaret", "karbon-vergisi", [], () => 0.99)`,
  );
  assert.equal(res.won, false);
  assert.equal(res.yes, 0);
  assert.equal(res.no, 5);
  assert.equal(res.lobby, 2);
  assert.equal(res.against, 7);
  assert.equal(res.voters, 7);
  // Teknoloji odaklı liderler lobi yapmaz.
  world(sim, "tech", 100);
  const calm = json(
    sim,
    `${D}.congress.vote(state, "serbest-ticaret", "karbon-vergisi", [], () => 0.99)`,
  );
  assert.equal(calm.lobby, 0);
});

test("madde 15: pay paydayı aşmaz; itibar paya ve paydaya birlikte girer", () => {
  const sim = game();
  world(sim, "tech", 100);
  sim.run("state.rivalWars.mediations = [state.day, state.day, state.day];");
  const res = json(
    sim,
    `${D}.congress.vote(state, "serbest-ticaret", "karbon-vergisi", [], () => 0)`,
  );
  assert.equal(res.reputation, 2, "itibar en çok 2 tam oy");
  assert.equal(res.votes, 7);
  assert.equal(res.voters, 7);
  assert.ok(res.votes <= res.voters);
  const t = json(sim, `${D}.congress.tally(state)`);
  assert.ok(t.yours <= t.total + 1e-9);
  assert.ok(Math.abs(t.yours + t.theirs - t.total) < 1e-9);
  assert.ok(Math.abs(t.yours - (5 * 0.85 + 2)) < 1e-9);
});

test("madde 15: eşitlikte öteki karar geçer; itibar oyu sayıma girer", () => {
  const sim = game();
  world(sim, "tech", 100);
  // İlk iki ülke seninle, üçü karşı: 2–3 kayıp.
  const order = (n) =>
    `(() => { let i = 0; return () => (i++ < ${n} ? 0 : 0.99); })()`;
  const lost = json(
    sim,
    `${D}.congress.vote(state, "bilim-fonu", "karbon-vergisi", [], ${order(2)})`,
  );
  assert.equal(lost.won, false);
  // Bir arabuluculuk: 2 ülke + 1 itibar = 3, karşı 3 → eşitlik, kayıp.
  sim.run("state.rivalWars.mediations = [state.day];");
  const tie = json(
    sim,
    `${D}.congress.vote(state, "bilim-fonu", "karbon-vergisi", [], ${order(2)})`,
  );
  assert.equal(tie.votes, 3);
  assert.equal(tie.against, 3);
  assert.equal(tie.won, false, "eşitlikte öteki karar");
  // Üç ülke + 1 itibar = 4, karşı 2 → kazanır.
  const won = json(
    sim,
    `${D}.congress.vote(state, "bilim-fonu", "karbon-vergisi", [], ${order(3)})`,
  );
  assert.equal(won.won, true);
});

test("madde 49: Silah ambargosu rakipler arası yeni savaşı seyrekleştirir", () => {
  const sim = game();
  const base = json(sim, `${D}.rivalWars.startChance(state)`);
  assert.equal(base, json(sim, `${D}.rivalWars.CFG.CHANCE`));
  sim.run(
    `state.congress.active = { id: "silah-ambargosu", until: state.day + 100 };`,
  );
  const slowed = json(sim, `${D}.rivalWars.startChance(state)`);
  assert.ok(Math.abs(slowed - base / 1.3) < 1e-12);
  // Uygun çift varken 0,0025'lik zar: ambargo yokken savaş açılır, varken açılmaz.
  sim.run(
    `state.day = 400; state.rivalWars = { wars: [], lastEnd: -9999, mediations: [] }; state.rivals[0].personality = "aggressive"; state.rivals[0].score = 100; state.rivals[1].score = 50;`,
  );
  const roll = (chance) =>
    `(() => { let i = 0; return () => (i++ === 0 ? ${chance} : 0.99); })()`;
  sim.run(`state.congress.active = null;`);
  const open = json(
    sim,
    `${D}.rivalWars.tick(state, ${roll(0.0025)}).map((e) => e.kind)`,
  );
  assert.deepEqual(open, ["start"]);
  sim.run(
    `state.rivalWars = { wars: [], lastEnd: -9999, mediations: [] }; state.congress.active = { id: "silah-ambargosu", until: state.day + 100 };`,
  );
  const shut = json(
    sim,
    `${D}.rivalWars.tick(state, ${roll(0.0025)}).map((e) => e.kind)`,
  );
  assert.deepEqual(shut, []);
});

test("madde 17: büyükelçi aynı ülkeye 30 günde bir; ikinci basış hiçbir şey yapmaz", () => {
  const sim = game();
  sim.run(`state.money = 1e9; state.day = 90; ${rel("abd")}.relation = 36;`);
  sim.call("conductDiplomacy", "abd", "ambassador");
  const once = json(sim, `${rel("abd")}.relation`);
  const money = json(sim, "state.money");
  for (let i = 0; i < 19; i += 1)
    sim.call("conductDiplomacy", "abd", "ambassador");
  assert.equal(json(sim, `${rel("abd")}.relation`), once);
  assert.equal(json(sim, "state.money"), money);
  const gate = json(
    sim,
    `${D}.diplomacy.canOperate(state, "abd", "ambassador")`,
  );
  assert.equal(gate.error, "ambassador-wait");
  assert.equal(gate.left, 30);
  assert.match(
    sim.read(`dipError("ambassador-wait", { left: 30 })`),
    /30 gün sonra/,
  );
  // Başka ülkeye aynı gün gönderilebilir.
  assert.equal(
    json(sim, `${D}.diplomacy.canOperate(state, "almanya", "ambassador").ok`),
    true,
  );
  sim.run("state.day = 119;");
  assert.equal(json(sim, `${D}.diplomacy.ambassadorWait(state, "abd")`), 1);
  sim.run("state.day = 120;");
  assert.equal(
    json(sim, `${D}.diplomacy.canOperate(state, "abd", "ambassador").ok`),
    true,
  );
});

test("madde 17: ambargo 90 gün sürer; sürerken yeniden uygulanamaz, ticaret imzalanamaz", () => {
  const sim = game();
  sim.run(`state.money = 1e9; state.day = 90; ${rel("abd")}.relation = 36;`);
  const first = json(
    sim,
    `${D}.diplomacy.sanction(state, "abd", { cost: price(100) })`,
  );
  assert.equal(first.ok, true);
  assert.equal(first.days, 90);
  const after = json(sim, `${rel("abd")}.relation`);
  const again = json(
    sim,
    `${D}.diplomacy.sanction(state, "abd", { cost: price(100) })`,
  );
  assert.equal(again.ok, false);
  assert.equal(again.error, "embargo-active");
  assert.equal(again.left, 90);
  assert.equal(json(sim, `${rel("abd")}.relation`), after);
  assert.equal(
    json(sim, `${D}.diplomacy.canOperate(state, "abd", "trade").error`),
    "embargo-active",
  );
  sim.run("state.day = 180;");
  assert.equal(
    json(sim, `${D}.diplomacy.canOperate(state, "abd", "sanction").ok`),
    true,
  );
});

test("Ö19: bekleyen işlemin düğmesi kalan günü yazar", () => {
  const sim = game();
  const dip = `${D}.diplomacy`;
  sim.run(`state.money = 1e9; state.day = 90; ${rel("abd")}.relation = 36;`);
  assert.equal(
    sim.read(`dipWaitLabel(${dip}, "abd", "ambassador")`),
    "Büyükelçi",
  );
  sim.call("conductDiplomacy", "abd", "ambassador");
  sim.run("state.day = 97;");
  assert.equal(
    sim.read(`dipWaitLabel(${dip}, "abd", "ambassador")`),
    "Büyükelçi · 23 gün",
  );
  sim.call("conductDiplomacy", "abd", "sanction");
  assert.equal(
    sim.read(`dipWaitLabel(${dip}, "abd", "sanction")`),
    "Ambargo sürüyor · 90 gün",
  );
  assert.match(
    sim.read(`dipTitle("x", ${dip}, "abd", "sanction", 0)`),
    /Ambargo sürüyor: 90 gün kaldı/,
  );
});

test("Ö14: ilişki defteri diplomasiye özel kaynakları ayrı yazar", () => {
  const sim = game();
  sim.run("advanceDay();");
  sim.run(`state.money = 1e9; ${rel("abd")}.relation = 40;`);
  sim.call("conductDiplomacy", "abd", "ambassador");
  sim.call("conductDiplomacy", "almanya", "sanction");
  sim.run("advanceDay();");
  const abd = sim.read(`relationWhy("abd")`);
  assert.match(abd, /Büyükelçi \+\d+/);
  assert.match(sim.read(`relationWhy("almanya")`), /Ambargo −15/);
  // Diplomatik olay kendi satırında, sürüklenmeyle karışmaz.
  sim.run(
    `state.dipIncidents = { nextDay: state.day + 1 }; for (const d of state.diplomacy) d.relation = 70;`,
  );
  sim.run("advanceDay();");
  const last = json(sim, "state.relationLedger.at(-1).by");
  const hit = Object.entries(last).find(([, row]) => row.incident);
  assert.ok(hit, JSON.stringify(last));
  assert.ok(hit[1].incident <= -10);
  for (const row of Object.values(last))
    for (const k of Object.keys(row))
      assert.notEqual(
        sim.read(`${D}.i18n.t("relLedger.${k}")`),
        `relLedger.${k}`,
        k,
      );
});

test("madde 48: toplam gerçek net değişim, hiç '−0' yazmaz", () => {
  const sim = game();
  sim.run(
    `state.day = 50; state.relationLedger = [{ day: 49, by: { abd: { drift: -1.2, tariff: 1, ambassador: 0.4 } } }];`,
  );
  // Gösterilen satırların toplamı −0,2 → "0"; gerçek net +0,2 → "0".
  assert.equal(
    sim.read(`relationWhy("abd")`),
    "Son 30 gün 0: Sürüklenme −1, Gümrük +1",
  );
  sim.run(
    `state.relationLedger = [{ day: 49, by: { abd: { drift: -3, ambassador: 0.9, aid: 0.9 } } }];`,
  );
  // Gerçek net −1,2 (gösterilmeyen küçük kaynaklar da sayılır).
  assert.equal(sim.read(`relationWhy("abd")`), "Son 30 gün −1: Sürüklenme −3");
  // Eski kayıttaki kaba etiket istikrar defterinin adıyla okunur.
  sim.run(
    `state.relationLedger = [{ day: 49, by: { abd: { factions: 4 } } }];`,
  );
  assert.equal(
    sim.read(`relationWhy("abd")`),
    "Son 30 gün +4: Hizip krizleri +4",
  );
});

test("madde 48: gerginlik bayrağı seviye rozetinden ayrı adla yazılır", () => {
  const sim = game();
  sim.run(`${rel("almanya")}.tenseUntil = state.day + 35;`);
  assert.equal(sim.read(`tenseFlag(${rel("almanya")})`), "Gerginlik 35 gün");
});

test("kongre penceresi iki tarafı yazar; sonuç satırı pay ≤ payda", () => {
  const sim = game();
  world(sim, "aggressive", 90);
  sim.run("state.rivalWars.mediations = [state.day];");
  sim.run(
    `pendingCongress = { guests: [] }; currentEvent = null; offerCongress();`,
  );
  const text = sim.read("currentEvent.description.tr");
  assert.match(
    text,
    /senin tarafın \d+,\d, karşı taraf \d+,\d \(toplam \d+,\d oy\)/,
  );
  assert.match(text, /karşı lobi|lobi oyu/);
  assert.match(text, /\+1 oy/);
  assert.equal(sim.read("currentEvent.relationLabel"), "congress");
  sim.run("resolveEvent(0);");
  const line = sim.read(
    `(events.find((e) => /Kongre kararı/.test(e.title)) || {}).detail`,
  );
  const m = line.match(
    /(\d+)–(\d+) \(senin tarafın (\d+) ülke \+ 1 itibar; karşı taraf (\d+) ülke/,
  );
  assert.ok(m, line);
  assert.equal(Number(m[1]), Number(m[3]) + 1);
  assert.equal(Number(m[3]) + Number(m[4]), 5);
  assert.doesNotMatch(line, /\d+,\d+\/\d/);
});

test("eski kayıt açılır: ambassadorDay ve sanctionUntil yoksa bekleme yok, bozuk değer düşer", () => {
  const { sim } = createSimulation({ countryId: "turkiye", days: 20 });
  const saved = JSON.parse(sim.read("buildSavePayload()"));
  for (const d of saved.state.diplomacy) {
    delete d.ambassadorDay;
    delete d.sanctionUntil;
  }
  sim.run(`applyLoadedGame(${JSON.stringify(saved)});`);
  assert.equal(json(sim, "state.day"), 20);
  const id = json(sim, "state.diplomacy[0].countryId");
  assert.equal(json(sim, `${D}.diplomacy.ambassadorWait(state, "${id}")`), 0);
  assert.equal(json(sim, `${D}.diplomacy.sanctionLeft(state, "${id}")`), 0);
  // Yeni alanlar kayıtta kalır.
  sim.run(`state.money = 1e9; ${rel(id)}.relation = 40;`);
  sim.call("conductDiplomacy", id, "ambassador");
  const again = JSON.parse(sim.read("buildSavePayload()"));
  assert.equal(again.state.diplomacy[0].ambassadorDay, 20);
  saved.state.diplomacy[0].ambassadorDay = "x";
  saved.state.diplomacy[1].sanctionUntil = 1.5;
  saved.state.diplomacy[2].sanctionUntil = 60;
  sim.run(`applyLoadedGame(${JSON.stringify(saved)});`);
  assert.equal(json(sim, "state.diplomacy[0].ambassadorDay ?? null"), null);
  assert.equal(json(sim, "state.diplomacy[1].sanctionUntil ?? null"), null);
  assert.equal(json(sim, "state.diplomacy[2].sanctionUntil"), 60);
  // Eski itibar listesi (yarım oy dönemi) tam oyla okunur.
  sim.run(
    "state.rivalWars = { wars: [], lastEnd: -9999, mediations: [state.day] };",
  );
  assert.equal(json(sim, `${D}.rivalWars.reputation(state).votes`), 1);
  const fixture = fs.readFileSync(
    path.join(root, "tests/fixtures/save-v1.json"),
    "utf8",
  );
  assert.ok(json(sim, `parseSave(${JSON.stringify(fixture)})`).saved);
});

test("Ö14: müttefik isteğine cevap defterde kendi satırında (yardım, tarafsızlık, ret)", () => {
  const sim = game();
  sim.run("advanceDay(); state.money = 1e9;");
  let n = 0;
  // a müttefik, b ile savaşta; a yardım ister.
  const setup = (a, b, bothAllies = false) => {
    n += 1;
    const ids = bothAllies ? [a, b] : [a];
    sim.run(
      `for (const d of state.diplomacy) if (${JSON.stringify(ids)}.includes(d.countryId)) Object.assign(d, { alliance: true, pact: true, trade: true, relation: 75 });`,
    );
    sim.run(
      `state.allyRequest = null; ${D}.rivalWars.ensure(state).wars = [{ id: "rw-${n}", a: ${JSON.stringify(b)}, b: ${JSON.stringify(a)}, start: state.day, front: 60, phase: "active", support: null }]; ${D}.diplomacy.allyRequestTick(state, () => 0);`,
    );
    assert.equal(sim.read("state.allyRequest.countryId"), a);
  };
  const row = (id) =>
    json(sim, `state.relationLedger.at(-1).by[${JSON.stringify(id)}] ?? {}`);

  setup("almanya", "brezilya");
  sim.call("answerAllyButton", "refuse");
  assert.ok(row("almanya").refusal <= -10, JSON.stringify(row("almanya")));

  setup("japonya", "hindistan", true);
  sim.call("answerAllyButton", "neutral");
  assert.equal(row("japonya").neutral, -4);
  assert.equal(row("hindistan").neutral, -4);

  setup("abd", "brezilya");
  sim.call("answerAllyButton", "help");
  assert.ok(row("abd").allyhelp > 0, JSON.stringify(row("abd")));

  // Cevapsız kalan istek de "Ret" satırına yazılır, "İttifak"a değil.
  setup("almanya", "hindistan");
  sim.run("state.allyRequest.until = state.day - 1;");
  sim.run("advanceDay();");
  assert.ok(row("almanya").refusal <= -7, JSON.stringify(row("almanya")));
  assert.equal(row("almanya").alliance ?? 0, 0);
  for (const k of ["neutral", "refusal", "allyhelp"])
    assert.notEqual(
      sim.read(`${D}.i18n.t("relLedger.${k}")`),
      `relLedger.${k}`,
    );
});
