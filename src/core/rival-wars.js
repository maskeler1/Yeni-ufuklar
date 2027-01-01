"use strict";

// 0.35.0 — Yapay zekâ ülkeleri kendi aralarında da savaşır (Dummynation ve
// NOVA Harita'dan). Eskiden savaşı yalnız oyuncu açabiliyordu, ya da bir
// rakip oyuncuya; dünya 10 yıl boyunca hiç değişmiyordu.
//
// Model bilerek yalın: iki rakip, tek bir cephe (0–100, 50 denge; yüksek
// değer saldıranın lehine). Güç rakibin puanından gelir. Cephe 10'un altına
// ya da 90'ın üstüne çıkınca savaş biter; 150 günde barış kendiliğinden
// imzalanır. Kazanan kaybedenin hazinesinin bir kısmını alır, kaybedenin
// istikrarı düşer. Oyuncu arabulucu olabilir ya da bir tarafı destekler.

(function (global) {
  const data = global.YeniUfuklarData || (global.YeniUfuklarData = {});

  const CFG = {
    MIN_DAY: 300, // ilk yıl savaş yok
    CHANCE: 0.003, // her gün, uygun her çift için (yılda ~1 savaş)
    COOLDOWN: 240, // bir savaş bittikten sonra bu kadar gün yeni savaş yok
    MAX_ACTIVE: 1,
    MAX_DAYS: 150,
    STEP: 8, // günlük cephe kayması katsayısı
    LOOT: 0.12, // kazanan, kaybedenin hazinesinin bu kadarını alır
    LOSER_STABILITY: -12,
    MEDIATE_DAYS: 2, // arabuluculuk bedeli: günlük gelir × bu
    SUPPORT_DAYS: 3, // bir tarafı destekleme bedeli: günlük gelir × bu
    SUPPORT_PUSH: 12, // destek cepheyi bu kadar iter
  };
  // 0.87.0 — V11: arabuluculuk her zaman kabul edilmez. Kabul şansı
  // %90 − |cephe − 50| × 1,2; önde olan taraf (cephe 50'den 5+ uzak) ilk 30
  // günde yarı olasılıkla kabul eder; en az %20. Ret bedel almaz, itibar
  // vermez; aynı savaşta 30 gün sonra yeniden denenir. Eskiden 81
  // arabuluculuğun 81'i kabul ediliyordu.
  const MEDIATION = {
    BASE: 0.9,
    PER_POINT: 0.012,
    MIN: 0.2,
    LEAD_GAP: 5,
    EARLY_DAYS: 30,
    EARLY_FACTOR: 0.5,
    RETRY_DAYS: 30,
  };

  const isRecord = (v) =>
    v !== null && typeof v === "object" && !Array.isArray(v);
  const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const en = () => data.i18n?.getLang?.() === "en";
  const tl = (tr, e) => (en() ? e : tr);

  // 0.88.0 — V12: her arabuluculuk tam oy, en çok 2 (eskiden yarım oy,
  // en çok 1,5; oylar tam sayı olduğu için 0,5 ve 1,5 boşa gidiyordu).
  const REPUTATION = {
    VOTE: 1,
    MAX_VOTES: 2,
    MAX: 6,
    WINDOW_DAYS: 1095,
  };
  function ensure(state) {
    if (!isRecord(state)) return null;
    if (!isRecord(state.rivalWars))
      state.rivalWars = { wars: [], lastEnd: -9999 };
    const rw = state.rivalWars;
    if (!Array.isArray(rw.wars)) rw.wars = [];
    rw.wars = rw.wars.filter(
      (w) =>
        isRecord(w) &&
        typeof w.a === "string" &&
        typeof w.b === "string" &&
        w.a !== w.b &&
        Number.isFinite(w.start),
    );
    if (rw.wars.length > 8) rw.wars = rw.wars.slice(-8);
    // 0.71.0 — B10: başarılı arabuluculukların günleri (itibar). Eski
    // kayıtta listede duran arabuluculuklardan kurulur.
    if (!Array.isArray(rw.mediations))
      rw.mediations = rw.wars
        .filter((w) => w.mediated === true && Number.isFinite(w.end))
        .map((w) => w.end);
    rw.mediations = rw.mediations
      .filter((d) => Number.isFinite(d) && d >= 0)
      .slice(-REPUTATION.MAX);
    for (const w of rw.wars) {
      w.front = clamp(num(w.front, 50), 0, 100);
      if (w.phase !== "ended") w.phase = "active";
      // 0.87.0 — istek günleri, tarafsızlık ve reddedilen arabuluculuk
      // (eski kayıtta yok; bozuk değer düşer).
      if (w.asks !== undefined) {
        if (!isRecord(w.asks)) delete w.asks;
        else
          for (const [id, d] of Object.entries(w.asks))
            if (!Number.isInteger(d)) delete w.asks[id];
      }
      if (w.neutral !== undefined && w.neutral !== true) delete w.neutral;
      if (w.mediateTry !== undefined && !Number.isFinite(w.mediateTry))
        delete w.mediateTry;
    }
    rw.lastEnd = num(rw.lastEnd, -9999);
    return rw;
  }

  function rivalById(state, id) {
    return (state.rivals ?? []).find((r) => r?.id === id) ?? null;
  }

  function nameOf(state, id) {
    const c = (data.countries ?? []).find((x) => x.id === id);
    return c?.shortName ?? rivalById(state, id)?.name ?? id;
  }

  function strength(rival) {
    // Puan sanayi, enerji, teknoloji ve hazineyi birlikte tartar.
    return (
      Math.max(1, num(rival?.score, 1)) *
      (0.6 + num(rival?.stability, 50) / 125)
    );
  }

  function active(state) {
    const rw = ensure(state);
    return rw ? rw.wars.filter((w) => w.phase === "active") : [];
  }

  function involving(state, id) {
    return active(state).find((w) => w.a === id || w.b === id) ?? null;
  }

  // Oyuncu bir rakiple savaşta mı? (Oyuncunun savaşındaki rakip başka
  // savaşa girmez.)
  function playerAtWarWith(state, id) {
    return (state.wars ?? []).some(
      (w) =>
        w?.phase === "active" &&
        (w.attacker?.countryId === id || w.defender?.countryId === id),
    );
  }

  function relationBetween(a, b) {
    // Rakipler arası ilişki: kişilik ve güç farkı. Saldırgan bir lider
    // kendinden belirgin güçlü olmayan komşuyu hedef alır; saldırgan iki
    // lider de birbirine düşman olabilir.
    const aggressive = a.personality === "aggressive";
    const notMuchStronger = strength(b) < strength(a) * 1.1;
    return { hostile: aggressive && notMuchStronger };
  }

  // 0.88.0 — madde 49: kongrenin "Silah ambargosu" kararı rakipler arası
  // savaşa da işler: yeni savaş olasılığı savaş çarpanına bölünür (×1,3 →
  // yaklaşık %23 daha seyrek). Eskiden karar yalnız oyuncunun savaş bedelini
  // değiştiriyor, hiç savaş açmayan oyuncu için etkisiz kalıyordu.
  function startChance(state) {
    const f = Number(data.congress?.warFactor?.(state));
    return CFG.CHANCE / (Number.isFinite(f) && f > 0 ? f : 1);
  }

  function maybeStart(state, rng) {
    const rw = ensure(state);
    const day = num(state.day, 1);
    if (day < CFG.MIN_DAY) return null;
    if (active(state).length >= CFG.MAX_ACTIVE) return null;
    if (day - rw.lastEnd < CFG.COOLDOWN) return null;
    const rivals = (state.rivals ?? []).filter(
      (r) => r?.id && r.id !== state.countryId && !playerAtWarWith(state, r.id),
    );
    for (const a of rivals) {
      for (const b of rivals) {
        if (a === b) continue;
        if (!relationBetween(a, b).hostile) continue;
        if (rng() >= startChance(state)) continue;
        const war = {
          id: `rw-${day}-${a.id}-${b.id}`,
          a: a.id,
          b: b.id,
          start: day,
          front: 50,
          phase: "active",
          support: null,
        };
        rw.wars.push(war);
        return {
          kind: "start",
          war,
          title: tl(
            `${nameOf(state, a.id)}, ${data.i18n?.suffix ? data.i18n.suffix(nameOf(state, b.id), "dat") : `${nameOf(state, b.id)}'a`} savaş açtı`,
            `${nameOf(state, a.id)} declared war on ${nameOf(state, b.id)}`,
          ),
          detail: tl(
            "Arabulucu olabilir ya da bir tarafı destekleyebilirsin (Diplomasi).",
            "You can mediate or back one side (Diplomacy).",
          ),
        };
      }
    }
    return null;
  }

  function finish(state, war, outcome, day) {
    const rw = ensure(state);
    war.phase = "ended";
    war.end = day;
    war.outcome = outcome;
    rw.lastEnd = day;
    if (outcome === "a" || outcome === "b") {
      const winner = rivalById(state, outcome === "a" ? war.a : war.b);
      const loser = rivalById(state, outcome === "a" ? war.b : war.a);
      if (winner && loser) {
        const loot = Math.round(num(loser.money) * CFG.LOOT);
        loser.money = Math.max(0, num(loser.money) - loot);
        winner.money = num(winner.money) + loot;
        loser.stability = clamp(
          num(loser.stability, 50) + CFG.LOSER_STABILITY,
          0,
          100,
        );
        winner.stability = clamp(num(winner.stability, 50) + 4, 0, 100);
      }
    }
    // Desteklediğin taraf kazandıysa ilişkin ısınır.
    if (war.support && (outcome === "a" || outcome === "b")) {
      const backed = war.support === (outcome === "a" ? war.a : war.b);
      const rel = (state.diplomacy ?? []).find(
        (d) => d.countryId === war.support,
      );
      if (rel)
        rel.relation = clamp(num(rel.relation) + (backed ? 8 : -4), 0, 100);
    }
    const winnerName =
      outcome === "a"
        ? nameOf(state, war.a)
        : outcome === "b"
          ? nameOf(state, war.b)
          : null;
    return {
      kind: "end",
      war,
      title: winnerName
        ? tl(`${winnerName} savaşı kazandı`, `${winnerName} won the war`)
        : tl(
            `${nameOf(state, war.a)} ile ${nameOf(state, war.b)} barış imzaladı`,
            `${nameOf(state, war.a)} and ${nameOf(state, war.b)} signed peace`,
          ),
      detail: winnerName
        ? tl(
            "Kaybeden hazinesinin bir kısmını kazanana ödedi, istikrarı düştü.",
            "The loser paid part of its treasury to the winner; its stability fell.",
          )
        : tl(
            "Savaş kazananı olmadan bitti.",
            "The war ended without a winner.",
          ),
    };
  }

  function tick(state, rng = Math.random) {
    const out = [];
    if (!isRecord(state) || state.ended) return out;
    ensure(state);
    const day = num(state.day, 1);
    for (const war of active(state)) {
      const a = rivalById(state, war.a);
      const b = rivalById(state, war.b);
      if (!a || !b) {
        out.push(finish(state, war, "peace", day));
        continue;
      }
      const sa = strength(a);
      const sb = strength(b);
      const balance = (sa - sb) / (sa + sb);
      war.front = clamp(war.front + balance * CFG.STEP * (0.5 + rng()), 0, 100);
      // Savaş iki tarafı da yorar.
      a.stability = clamp(num(a.stability, 50) - 0.05, 0, 100);
      b.stability = clamp(num(b.stability, 50) - 0.05, 0, 100);
      if (war.front >= 90) out.push(finish(state, war, "a", day));
      else if (war.front <= 10) out.push(finish(state, war, "b", day));
      else if (day - war.start >= CFG.MAX_DAYS)
        out.push(finish(state, war, "peace", day));
    }
    const started = maybeStart(state, rng);
    if (started) out.push(started);
    return out;
  }

  function dailyIncome(state) {
    return Math.max(1, num(globalThis.ratesFor?.(state)?.money, 60));
  }

  // 0.71.0 — B10: arabuluculuk itibarı. Son 3 yılda rakipler arası savaşı
  // bitiren her arabuluculuk, dünya kongresinde oyuncuya oy ekler
  // (0.88.0 — tam oy, en çok 2). Sıralama ya da zafer değil; yalnız
  // kongre ağırlığı.
  function reputation(state) {
    const rw = ensure(state);
    if (!rw) return { count: 0, votes: 0 };
    const day = num(state.day, 1);
    const count = rw.mediations.filter(
      (d) => day - d < REPUTATION.WINDOW_DAYS,
    ).length;
    return {
      count,
      votes: Math.min(REPUTATION.MAX_VOTES, count * REPUTATION.VOTE),
    };
  }

  function mediateCost(state) {
    return Math.round(dailyIncome(state) * CFG.MEDIATE_DAYS);
  }
  function supportCost(state) {
    return Math.round(dailyIncome(state) * CFG.SUPPORT_DAYS);
  }

  function mediateChance(state, war) {
    if (!isRecord(war)) return 0;
    const gap = Math.abs(num(war.front, 50) - 50);
    let p = MEDIATION.BASE - gap * MEDIATION.PER_POINT;
    const days = num(state?.day, 1) - num(war.start, num(state?.day, 1));
    if (gap >= MEDIATION.LEAD_GAP && days < MEDIATION.EARLY_DAYS)
      p *= MEDIATION.EARLY_FACTOR;
    return clamp(p, MEDIATION.MIN, MEDIATION.BASE);
  }

  // Reddedilen arabuluculuktan sonra kaç gün beklenir (0 = denenebilir).
  function mediateWait(state, war) {
    if (!isRecord(war) || !Number.isFinite(war.mediateTry)) return 0;
    return Math.max(
      0,
      MEDIATION.RETRY_DAYS - (num(state?.day, 1) - war.mediateTry),
    );
  }

  function mediate(state, warId, rng = Math.random) {
    const war = active(state).find((w) => w.id === warId);
    if (!war) return { ok: false, error: "no-war" };
    const wait = mediateWait(state, war);
    if (wait > 0) return { ok: false, error: "wait", days: wait };
    const cost = mediateCost(state);
    if (num(state.money) < cost) return { ok: false, error: "money", cost };
    const chance = mediateChance(state, war);
    const day = num(state.day, 1);
    if (rng() >= chance) {
      war.mediateTry = day;
      return {
        ok: true,
        accepted: false,
        chance,
        cost: 0,
        days: MEDIATION.RETRY_DAYS,
        title: tl(
          `${nameOf(state, war.a)} ile ${nameOf(state, war.b)} arabuluculuğu reddetti`,
          `${nameOf(state, war.a)} and ${nameOf(state, war.b)} turned down mediation`,
        ),
      };
    }
    state.money -= cost;
    for (const id of [war.a, war.b]) {
      const rel = (state.diplomacy ?? []).find((d) => d.countryId === id);
      if (rel) rel.relation = clamp(num(rel.relation) + 6, 0, 100);
    }
    // Bu savaşta yardım isteyen müttefik kırgın kalır (diplomacy.js).
    const settled = data.diplomacy?.settleMediation?.(state, war.id) ?? null;
    data.goals?.noteDeed?.(state);
    war.mediated = true;
    const rw = ensure(state);
    rw.mediations.push(day);
    rw.mediations = rw.mediations.slice(-REPUTATION.MAX);
    const res = finish(state, war, "peace", day);
    return {
      ok: true,
      accepted: true,
      chance,
      cost,
      resented: settled?.countryId ?? null,
      ...res,
    };
  }

  function support(state, warId, sideId) {
    const war = active(state).find((w) => w.id === warId);
    if (!war) return { ok: false, error: "no-war" };
    if (sideId !== war.a && sideId !== war.b)
      return { ok: false, error: "side" };
    if (war.support) return { ok: false, error: "already" };
    const cost = supportCost(state);
    if (num(state.money) < cost) return { ok: false, error: "money", cost };
    state.money -= cost;
    war.support = sideId;
    war.front = clamp(
      war.front + (sideId === war.a ? 1 : -1) * CFG.SUPPORT_PUSH,
      0,
      100,
    );
    const other = sideId === war.a ? war.b : war.a;
    const relS = (state.diplomacy ?? []).find((d) => d.countryId === sideId);
    const relO = (state.diplomacy ?? []).find((d) => d.countryId === other);
    if (relS) relS.relation = clamp(num(relS.relation) + 10, 0, 100);
    if (relO) relO.relation = clamp(num(relO.relation) - 12, 0, 100);
    // 0.87.0 — müttefiki desteklemek güveni artırır, bu savaştaki
    // bekleyen isteği kapatır (diplomacy.js); hedef için emek sayılır.
    const settled = data.diplomacy?.settleSupport?.(state, war.id, sideId);
    if (relS?.alliance) data.goals?.noteDeed?.(state);
    return { ok: true, cost, settled: settled?.kind ?? null };
  }

  data.rivalWars = {
    CFG,
    ensure,
    active,
    involving,
    tick,
    mediate,
    mediateChance,
    mediateWait,
    MEDIATION,
    reputation,
    REPUTATION,
    startChance,
    support,
    mediateCost,
    supportCost,
    nameOf,
  };
})(globalThis);
