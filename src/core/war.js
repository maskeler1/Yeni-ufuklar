"use strict";

(function (global) {
  const data = global.YeniUfuklarData || (global.YeniUfuklarData = {});

  const ATTACK_COST = { money: 150, energy: 40 };
  const COOLDOWN_DAYS = 5;
  const GAIN_RATIO = 0.25;
  const MAX_GAIN = 300;

  function militaryStrength(entity) {
    if (!entity || typeof entity !== "object") return 0;
    const power = Number.isFinite(entity.power) ? entity.power : 0;
    const tech = Number.isFinite(entity.tech) ? entity.tech : 0;
    const industry = Number.isFinite(entity.industry) ? entity.industry : 0;
    return power * 10 + tech * 5 + industry * 3;
  }

  function attackChance(attacker, defender) {
    const attack = militaryStrength(attacker);
    const defense = militaryStrength(defender);
    const total = attack + defense;
    if (total <= 0) return 0.5;
    return Math.min(0.85, Math.max(0.15, attack / total));
  }

  function canAttack(player, relation, currentDay) {
    if (!player || !relation || !Number.isFinite(currentDay)) return false;
    if (!Number.isFinite(player.money) || player.money < ATTACK_COST.money)
      return false;
    if (!Number.isFinite(player.energy) || player.energy < ATTACK_COST.energy)
      return false;
    if (
      Number.isFinite(relation.lastAttackDay) &&
      currentDay - relation.lastAttackDay < COOLDOWN_DAYS
    )
      return false;
    return true;
  }

  function cooldownRemaining(relation, currentDay) {
    if (
      !relation ||
      !Number.isFinite(relation.lastAttackDay) ||
      !Number.isFinite(currentDay)
    )
      return 0;
    return Math.max(0, COOLDOWN_DAYS - (currentDay - relation.lastAttackDay));
  }

  function resolveAttack(
    player,
    rival,
    relation,
    currentDay,
    random = Math.random,
  ) {
    if (!canAttack(player, relation, currentDay)) return null;
    const chance = attackChance(player, rival);
    const success = random() < chance;

    player.money -= ATTACK_COST.money;
    player.energy -= ATTACK_COST.energy;
    relation.lastAttackDay = currentDay;

    if (success) {
      const rivalMoney = Number.isFinite(rival.money)
        ? Math.max(0, rival.money)
        : 0;
      const gain = Math.min(MAX_GAIN, Math.round(rivalMoney * GAIN_RATIO));
      rival.money = rivalMoney - gain;
      rival.stability = Math.max(
        0,
        (Number.isFinite(rival.stability) ? rival.stability : 50) - 5,
      );
      player.money += gain;
      player.stability = Math.min(
        100,
        Math.max(
          20,
          (Number.isFinite(player.stability) ? player.stability : 50) - 2,
        ),
      );
      relation.relation = Math.max(0, relation.relation - 25);
      return { success: true, gain, chance };
    }

    player.stability = Math.max(
      20,
      (Number.isFinite(player.stability) ? player.stability : 50) - 5,
    );
    relation.relation = Math.max(0, relation.relation - 30);
    return { success: false, gain: 0, chance };
  }

  data.war = {
    ATTACK_COST,
    COOLDOWN_DAYS,
    GAIN_RATIO,
    MAX_GAIN,
    militaryStrength,
    attackChance,
    canAttack,
    cooldownRemaining,
    resolveAttack,
  };
})(globalThis);
