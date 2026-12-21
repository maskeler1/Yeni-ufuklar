"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "../..");
const dataFiles = [
  "src/data/countries.js",
  "src/data/projects.js",
  "src/data/research.js",
  "src/data/regions.js",
  "src/data/random-events.js",
  "src/data/achievements.js",
  "src/core/game-config.js",
  "src/core/rival-ai.js",
  "src/core/history.js",
  "src/core/achievements.js",
  "src/core/shortcuts.js",
  "src/core/advisor.js",
  "src/core/sfx.js",
  "src/core/war.js",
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

const player = () => ({
  money: 1000,
  energy: 100,
  stability: 80,
  power: 4,
  tech: 5,
  industry: 4,
});
const rival = () => ({
  money: 600,
  stability: 75,
  power: 2,
  tech: 2,
  industry: 2,
});
const relation = () => ({
  countryId: "abd",
  relation: 40,
  trade: false,
  pact: false,
  alliance: false,
});

test("askeri güç bileşenlerinden hesaplanır", () => {
  assert.equal(
    data.war.militaryStrength({ power: 4, tech: 5, industry: 4 }),
    40 + 25 + 12,
  );
  assert.equal(
    data.war.militaryStrength({ power: 0, tech: 0, industry: 0 }),
    0,
  );
  assert.equal(data.war.militaryStrength(null), 0);
  assert.equal(
    data.war.militaryStrength({ power: "x", tech: NaN, industry: 2 }),
    6,
  );
});

test("saldırı olasılığı %15-%85 aralığında kalır", () => {
  const strong = { power: 30, tech: 30, industry: 30 };
  const weak = { power: 0, tech: 0, industry: 0 };
  assert.equal(data.war.attackChance(strong, weak), 0.85);
  assert.equal(data.war.attackChance(weak, strong), 0.15);
  assert.equal(data.war.attackChance(weak, weak), 0.5);
  const balanced = data.war.attackChance(player(), rival());
  assert.ok(balanced > 0.5 && balanced < 0.85, `dengeli olasılık=${balanced}`);
});

test("saldırı maliyeti ve bekleme süresi uygulanır", () => {
  assert.equal(data.war.ATTACK_COST.money, 175);
  assert.equal(data.war.ATTACK_COST.energy, undefined);
  assert.equal(data.war.COOLDOWN_DAYS, 5);

  assert.equal(data.war.canAttack(player(), relation(), 10), true);

  const poor = player();
  poor.money = 100;
  assert.equal(data.war.canAttack(poor, relation(), 10), false);

  // Enerji kaynağı kalktı: enerjisiz oyuncu da akın yapabilir.
  const noEnergy = player();
  noEnergy.energy = 0;
  assert.equal(data.war.canAttack(noEnergy, relation(), 10), true);

  const onCooldown = relation();
  onCooldown.lastAttackDay = 8;
  assert.equal(data.war.canAttack(player(), onCooldown, 10), false);
  assert.equal(data.war.canAttack(player(), onCooldown, 13), true);
  assert.equal(data.war.cooldownRemaining(onCooldown, 10), 3);
  assert.equal(data.war.cooldownRemaining(relation(), 10), 0);
});

test("başarılı saldırı ganimet transferi ve sonuçları uygular", () => {
  const p = player();
  const r = rival();
  const rel = relation();
  const outcome = data.war.resolveAttack(p, r, rel, 10, () => 0); // hep başarı
  assert.equal(outcome.success, true);
  assert.ok(outcome.gain > 0 && outcome.gain <= data.war.MAX_GAIN);
  assert.equal(p.money, 1000 - 175 + outcome.gain);
  assert.equal(p.energy, 100, "enerjiye dokunulmaz");
  assert.equal(r.money, 600 - outcome.gain);
  assert.equal(r.stability, 70);
  assert.equal(rel.lastAttackDay, 10);
  assert.equal(rel.relation, 15);
  assert.ok(p.stability <= 79);
});

test("başarısız saldırı ekonomiyi ve ilişkiyi cezalandırır", () => {
  const p = player();
  const r = rival();
  const rel = relation();
  const outcome = data.war.resolveAttack(p, r, rel, 10, () => 0.999); // hep başarısız
  assert.equal(outcome.success, false);
  assert.equal(outcome.gain, 0);
  assert.equal(p.money, 825);
  assert.equal(p.energy, 100, "enerjiye dokunulmaz");
  assert.equal(r.money, 600);
  assert.equal(rel.relation, 10);
  assert.equal(p.stability, 75);
  assert.equal(rel.lastAttackDay, 10);
});

test("bekleme süresi dolmadan ikinci saldırı engellenir", () => {
  const p = player();
  const r = rival();
  const rel = relation();
  assert.notEqual(
    data.war.resolveAttack(p, r, rel, 10, () => 0),
    null,
  );
  assert.equal(
    data.war.resolveAttack(p, r, rel, 11, () => 0),
    null,
  );
  assert.equal(
    data.war.resolveAttack(p, r, rel, 14, () => 0),
    null,
  );
  assert.notEqual(
    data.war.resolveAttack(p, r, rel, 15, () => 0),
    null,
  );
});

test("saldırı sonucu kayıt doğrulamasının sınırlarını bozmaz", () => {
  const saved = JSON.parse(readProjectFile("tests/fixtures/save-v1.json"));
  assert.equal(data.validateSave(saved), true);

  const withAttack = structuredClone(saved);
  withAttack.state.diplomacy[0].lastAttackDay = 5;
  assert.equal(data.validateSave(withAttack), true);

  const badDay = structuredClone(saved);
  badDay.state.diplomacy[0].lastAttackDay = data.config.ENDLESS_DAY_CAP + 1;
  assert.equal(data.validateSave(badDay), false);

  const notInt = structuredClone(saved);
  notInt.state.diplomacy[0].lastAttackDay = 2.5;
  assert.equal(data.validateSave(notInt), false);
});
