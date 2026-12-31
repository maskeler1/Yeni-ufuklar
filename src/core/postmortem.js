"use strict";

// 0.38.0 — oyun sonu çözümlemesi ve tekrar izleme (B15, madde 26).
// Oyun bittiğinde neden bittiğini (son günlerin istikrar seyri, küskün
// hizipler, açlık, iflas, savaş, isyan, son ağır olaylar) ve oyunun yıl yıl
// özetini (yıl sonu karneleri, dönüm noktaları) kayıttaki verilerden
// çıkarır. Yeni veri tutmaz; state.history (son 120 gün), state.yearbook
// ve state.chronicle yeter.
(function (global) {
  const data = global.YeniUfuklarData || (global.YeniUfuklarData = {});

  const isRecord = (v) =>
    v !== null && typeof v === "object" && !Array.isArray(v);
  const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
  const L = (tr, en) => ({ tr, en });

  const LOOKBACK = 60; // istikrar seyri için geriye bakılan gün
  const FACTION_LOW = 35;
  const TURNING_TYPES = ["savas", "kriz", "isyan", "afet"];
  const TURNING_LIMIT = 10;
  const RECENT_LIMIT = 5;

  // 0.0.0-a23 — ad her iki dil için ayrı okunur; eskiden TR ve EN metne
  // oyunun o anki dilindeki ad giriyordu ("Intellectuals (%24)").
  function factionName(id, lang) {
    const key = `fac.${id}`;
    const dict = data.i18n?.DICT;
    const text = dict
      ? (dict[lang]?.[key] ?? dict.tr?.[key])
      : data.i18n?.t?.(key);
    return text && text !== key ? text : id;
  }

  // Son günlerin istikrar dizisi (en çok 120 gün).
  function stabilitySeries(state) {
    const list = Array.isArray(state?.history) ? state.history : [];
    return list
      .filter((e) => isRecord(e) && Number.isFinite(e.stability))
      .map((e) => ({ day: num(e.day), value: num(e.stability) }));
  }

  // Oyunun neden bittiği: en ağırdan hafife sıralı gerekçeler.
  function causes(state) {
    if (!isRecord(state)) return [];
    const out = [];
    const series = stabilitySeries(state);
    const end = series[series.length - 1];
    const startIndex = Math.max(0, series.length - 1 - LOOKBACK);
    const start = series[startIndex];
    if (start && end && start.value - end.value >= 10) {
      const days = Math.max(1, end.day - start.day);
      out.push({
        kind: "stability",
        weight: start.value - end.value,
        text: L(
          `İstikrar son ${days} günde ${Math.round(start.value)} puandan ${Math.round(end.value)} puana indi.`,
          `Stability fell from ${Math.round(start.value)} to ${Math.round(end.value)} in the last ${days} days.`,
        ),
      });
    }
    const factions = isRecord(state.factions) ? state.factions : {};
    const low = Object.entries(factions)
      .filter(([, v]) => Number.isFinite(Number(v)) && Number(v) < FACTION_LOW)
      .sort((a, b) => a[1] - b[1]);
    if (low.length) {
      const names = (lang) =>
        low
          .map(([id, v]) =>
            lang === "en"
              ? `${factionName(id, "en")} (${Math.round(v)}%)`
              : `${factionName(id, "tr")} (%${Math.round(v)})`,
          )
          .join(", ");
      out.push({
        kind: "factions",
        weight: 40 - num(low[0][1]),
        text: L(
          `Küskün hizipler: ${names("tr")}. Memnuniyeti 35'in altındaki hizip her gün istikrarı düşürür.`,
          `Unhappy factions: ${names("en")}. A faction below 35 lowers stability every day.`,
        ),
      });
    }
    if (num(state.food, 100) <= 0)
      out.push({
        kind: "food",
        weight: 30,
        text: L(
          "Gıda stoku tükendi; açlık istikrarı her gün düşürdü.",
          "Food ran out; hunger lowered stability every day.",
        ),
      });
    if (num(state.money, 1) <= 0 || state.endReason === "bankruptcy")
      out.push({
        kind: "money",
        weight: 30,
        text: L(
          "Hazine boşaldı; giderler karşılanamadı.",
          "The treasury ran dry; expenses could not be paid.",
        ),
      });
    const atWar = (state.wars ?? []).some((w) => w?.phase === "active");
    if (atWar || data.army?.atWar?.(state))
      out.push({
        kind: "war",
        weight: 20,
        text: L(
          "Ülke savaştaydı; savaş gideri ve kayıplar istikrarı yıprattı.",
          "The country was at war; war costs and losses wore stability down.",
        ),
      });
    if (state.unrest?.active || state.endReason === "uprising")
      out.push({
        kind: "unrest",
        weight: 25,
        text: L(
          "Huzursuzluk çözülmeden büyüdü.",
          "Unrest grew without being resolved.",
        ),
      });
    if (state.endReason === "election") {
      const last = state.politics?.history?.slice(-1)[0];
      out.push({
        kind: "election",
        weight: 50,
        text: L(
          `Erken seçimde oyların %${last ? Math.round(last.share) : "?"} kadarını aldın; iktidara dönmek için %50 gerekiyordu.`,
          `You won about ${last ? Math.round(last.share) : "?"}% in the early election; returning to power needed 50%.`,
        ),
      });
    }
    const hoard = num(data.centralBank?.hoardInflation?.(state));
    if (hoard >= 10)
      out.push({
        kind: "hoard",
        weight: hoard,
        text: L(
          "Hazinede yatan fazla para enflasyonu yükseltti ve halkı huzursuz etti.",
          "Idle money in the treasury pushed inflation up and stirred unrest.",
        ),
      });
    return out.sort((a, b) => b.weight - a.weight);
  }

  // Son ağır gelişmeler (kroniğin son 30 günü, önemli türler önce).
  function recentBlows(state) {
    const list = Array.isArray(state?.chronicle) ? state.chronicle : [];
    const day = num(state?.day, 1);
    return (
      list
        .filter((e) => isRecord(e) && day - num(e.day) <= 30)
        .filter((e) =>
          ["olay", "kriz", "isyan", "savas", "hizip", "afet"].includes(e.type),
        )
        // 0.44.0 — başarımlar "ağır gelişme" değil (8 günlük oyunda listede
        // yalnız "İlk Beş Gün" ve "Dört Dörtlük" vardı).
        .filter((e) => !/^(Başarım|Achievement): /.test(String(e.title)))
        .slice(-RECENT_LIMIT)
        .reverse()
        .map((e) => ({ day: e.day, type: e.type, title: e.title }))
    );
  }

  // Yıl yıl özet: yıl sonu karneleri ve süren yıl.
  function years(state) {
    const snap = data.yearbook?.snapshot?.(state);
    if (!snap) return [];
    const rows = [...(snap.reports ?? [])];
    if (snap.current && snap.current.days > 0) rows.push(snap.current);
    return rows.map((r) => ({
      year: r.year,
      days: r.days,
      growth: r.growth,
      happiness: r.happiness,
      inflation: r.inflation,
      overall: r.overall,
      warDays: r.warDays,
    }));
  }

  // Dönüm noktaları: savaşlar, krizler, isyanlar, afetler, çağ ve bölüm
  // açılışları (kroniğin ilk satırlarından).
  function turningPoints(state) {
    const list = Array.isArray(state?.chronicle) ? state.chronicle : [];
    const era = /Çağ|çağ|era|Era|bölüm|chapter/;
    const picked = list.filter(
      (e) =>
        isRecord(e) &&
        (TURNING_TYPES.includes(e.type) ||
          (e.type === "sistem" && era.test(String(e.title)))),
    );
    // Aynı başlık bir kez; en çok TURNING_LIMIT, zamana yayılmış.
    const seen = new Set();
    const unique = picked.filter((e) => {
      if (seen.has(e.title)) return false;
      seen.add(e.title);
      return true;
    });
    if (unique.length <= TURNING_LIMIT)
      return unique.map((e) => ({ day: e.day, type: e.type, title: e.title }));
    // İlk ve son dahil, aradakiler eşit aralıklı.
    const out = [];
    for (let i = 0; i < TURNING_LIMIT; i += 1) {
      const e =
        unique[Math.round((i * (unique.length - 1)) / (TURNING_LIMIT - 1))];
      out.push({ day: e.day, type: e.type, title: e.title });
    }
    return out;
  }

  function build(state) {
    return {
      causes: causes(state),
      recent: recentBlows(state),
      series: stabilitySeries(state),
      years: years(state),
      turning: turningPoints(state),
    };
  }

  data.postmortem = {
    LOOKBACK,
    FACTION_LOW,
    causes,
    recentBlows,
    stabilitySeries,
    years,
    turningPoints,
    build,
  };
})(globalThis);
