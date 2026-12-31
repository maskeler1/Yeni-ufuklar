"use strict";

// Ek özellik — Danışman kartları (kabine toplantısı).
//
// Ülkede büyük bir sorun belirince (yüksek enflasyon, düşük istikrar, boş
// hazine, gıda sıkıntısı, uzayan savaş, işsizlik) ya da hazine bolken büyük
// bir yatırım fırsatı çıkınca kabine toplanır: üç bakanlık farklı bir çözüm
// önerir, sen birini seçersin. Atanmış bir bakan varsa öneriyi o bakan getirir;
// önerisi seçilen bakanın sadakati artar, seçilmeyenlerinki biraz düşer.
//
// Kart bir bildirimle gelir, pencere açmaz; Devlet grubundaki danışman
// panelinde 15 gün bekler; karar verilmezse düşer ve istikrardan 1 (Kolay'da 0,5) götürür. Aynı konu 60 gün içinde tekrar gelmez; iki kart
// arasında en az 25 gün olur.
//
// Bazı seçeneklerin etkisi zamana yayılır: enflasyon önlemi 60 gün sürer,
// tarım desteği 30 gün gıda üretir, dış borç ya da savaş bonosu bugün para
// getirir ama taksitle geri ödenir.
//
// Bu modülün kendi zar dizisi yoktur; seçim kuralla yapılır ve oyunun genel
// zar sırasına dokunmaz.
//
// Erişim: globalThis.YeniUfuklarData.council
(function (global) {
  const data = global.YeniUfuklarData || (global.YeniUfuklarData = {});

  const isRecord = (v) =>
    v !== null && typeof v === "object" && !Array.isArray(v);
  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
  const num = (v, fallback = 0) =>
    Number.isFinite(Number(v)) ? Number(v) : fallback;
  const r2 = (v) => Math.round(v * 100) / 100;

  const CFG = {
    firstDay: 12,
    gap: 25, // iki kart arası en az gün
    issueCooldown: 60, // aynı konu en az bu kadar gün sonra
    waits: 15, // kart bu kadar gün bekler
    // 0.0.0-a13 — Ö51: karar verilmeyen kart istikrardan 1 götürür (kart
    // yok sayılan bir bildirim olmaktan çıkar).
    lapsePenalty: 1,
    // Kolay'da yarısı: hiçbir şey yapmayan oyuncu 3 yıl dayanır (karar 5).
    lapsePenaltyEasy: 0.5,
    // 0.0.0-a13 — madde 79 (V15): tetikler günlük gelir cinsinden. Bütçe
    // kartı hazine 5 günlük gelirin altına inince, yatırım kartı hazine 60
    // günlük geliri geçince gelir (en az eski 300 / 3.000 birim). Eskiden ham
    // eşikle geç oyunda bütçe kartı hiç gelmiyor, yatırım kartı hep geliyordu.
    budgetDays: 5,
    budgetFloor: 300,
    investDays: 60,
    investFloor: 3000,
  };

  // 0.0.0-a13 — madde 79: kart tutarları ve ödülleri fiyat ölçeğiyle büyür
  // (config.price). Eskiden 1.100. günde Hastane (600 birim) günlük gelirin
  // 0,023'ü ediyordu; istikrar ve sanayi kartları bedavaydı.
  function priced(state, base) {
    const n = Number(base) || 0;
    return data.config?.price ? data.config.price(state, n) : n;
  }

  function dailyIncome(state) {
    try {
      return Math.max(1, num(global.ratesFor?.(state)?.money, 60));
    } catch {
      return 60;
    }
  }

  // Karar verilmeyen kartın istikrar bedeli (zorluğa göre).
  function lapsePenaltyOf(state) {
    return state?.difficulty === "easy"
      ? CFG.lapsePenaltyEasy
      : CFG.lapsePenalty;
  }

  // Bütçe ve yatırım kartının hazine eşiği (oyun birimi).
  function budgetLine(state) {
    return Math.max(CFG.budgetFloor, CFG.budgetDays * dailyIncome(state));
  }
  function investLine(state) {
    return Math.max(CFG.investFloor, CFG.investDays * dailyIncome(state));
  }

  // Seçeneğin bugünkü etkileri: para ve borç tutarı ölçekli; diğerleri aynen.
  function effectsOf(state, option) {
    const fx = isRecord(option?.effects) ? option.effects : {};
    const out = { ...fx };
    if (fx.money) out.money = priced(state, fx.money);
    if (isRecord(fx.loan))
      out.loan = { ...fx.loan, amount: priced(state, fx.loan.amount) };
    return out;
  }

  function playerIso(state) {
    return data.war?.isoFor?.(state?.countryId) ?? null;
  }

  function inflation(state) {
    const v = Number(data.currency?.inflationOf?.(state));
    return Number.isFinite(v) ? v : 0;
  }

  function unemploymentGap(state) {
    const c = data.worldEcon?.countryOf?.(state, playerIso(state));
    if (!c) return 0;
    return num(c.unemployment) - num(c.baseUnemployment);
  }

  function longestWar(state) {
    const iso = playerIso(state);
    const day = num(state?.day, 1);
    let best = null;
    for (const w of data.war?.activeWars?.(state) ?? []) {
      if (!w.sides?.[iso]) continue;
      if (!best || num(w.startDay) < num(best.startDay)) best = w;
    }
    return best ? { war: best, days: day - num(best.startDay, day) } : null;
  }

  // Konular: sıra öncelik sırasıdır. effects: anlık (money, stability, food,
  // science, industry, unemployment, life, recruit, enemyRelation) ya da
  // zamana yayılan (inflation, foodDaily, loan).
  const ISSUES = [
    {
      id: "savas",
      icon: "⚔",
      when: (s) => (longestWar(s)?.days ?? 0) >= 10,
      options: [
        {
          id: "seferberlik",
          ministry: "savunma",
          effects: { money: -300, stability: -2, recruit: 0.08 },
        },
        {
          id: "arabulucu",
          ministry: "disisleri",
          effects: { money: -50, stability: 2, enemyRelation: 10 },
        },
        {
          id: "bono",
          ministry: "hazine",
          effects: { loan: { amount: 300, days: 150, rate: 1.25 } },
        },
      ],
    },
    {
      id: "enflasyon",
      icon: "%",
      when: (s) => inflation(s) >= 25,
      options: [
        {
          id: "faiz",
          ministry: "hazine",
          effects: { stability: -3, inflation: { add: -4, days: 60 } },
        },
        {
          id: "maas",
          ministry: "calisma",
          effects: {
            money: -250,
            stability: 5,
            inflation: { add: 1, days: 60 },
          },
        },
        {
          id: "uretim",
          ministry: "sanayi",
          effects: { money: -150, inflation: { add: -1.5, days: 60 } },
        },
      ],
    },
    {
      id: "istikrar",
      icon: "⚖",
      when: (s) => num(s.stability, 50) < 40,
      options: [
        {
          id: "guvenlik",
          ministry: "icisleri",
          effects: { money: -80, stability: 3 },
        },
        {
          id: "paket",
          ministry: "calisma",
          effects: { money: -250, stability: 7 },
        },
        {
          id: "reform",
          ministry: "adalet",
          effects: { money: -120, stability: 4, science: 5 },
        },
      ],
    },
    {
      id: "gida",
      icon: "🌾",
      when: (s) => num(s.food, 999) < 100,
      options: [
        {
          id: "ciftci",
          ministry: "tarim",
          effects: { money: -200, foodDaily: { add: 3, days: 30 } },
        },
        {
          id: "ithalat",
          ministry: "hazine",
          effects: { money: -150, food: 80 },
        },
        {
          id: "denetim",
          ministry: "icisleri",
          effects: { food: 30, stability: -3 },
        },
      ],
    },
    {
      id: "butce",
      icon: "₺",
      when: (s) => num(s.day) >= 20 && num(s.money) < budgetLine(s),
      options: [
        {
          id: "kemer",
          ministry: "hazine",
          effects: { money: 200, stability: -4 },
        },
        {
          id: "vergi",
          ministry: "icisleri",
          effects: { money: 150, stability: -2 },
        },
        {
          id: "borc",
          ministry: "disisleri",
          effects: { loan: { amount: 400, days: 200, rate: 1.2 } },
        },
      ],
    },
    {
      id: "issizlik",
      icon: "👷",
      when: (s) => unemploymentGap(s) >= 1,
      options: [
        {
          id: "istihdam",
          ministry: "calisma",
          effects: { money: -250, unemployment: -1 },
        },
        {
          id: "sanayi",
          ministry: "sanayi",
          effects: { money: -400, industry: 1, unemployment: -0.5 },
        },
        {
          id: "meslek",
          ministry: "egitim",
          effects: { money: -150, science: 10, unemployment: -0.5 },
        },
      ],
    },
    {
      id: "yatirim",
      icon: "🏗",
      when: (s) => num(s.money) >= investLine(s),
      options: [
        {
          id: "ulasim",
          ministry: "ulasim",
          effects: { money: -800, industry: 1, stability: 1 },
        },
        {
          id: "hastane",
          ministry: "saglik",
          effects: { money: -600, stability: 4, life: 0.3 },
        },
        {
          id: "universite",
          ministry: "egitim",
          effects: { money: -700, science: 40 },
        },
      ],
    },
    // 0.20.0 — barış ve bolluk zamanı konuları. Eskiden istikrarlı bir
    // oyunda yıl boyunca yalnız enflasyon, işsizlik ve yatırım kartları
    // sırayla geliyordu.
    {
      id: "ihracat",
      icon: "⚓",
      when: (s) => num(s.day) >= 30 && num(s.stability, 50) >= 60,
      options: [
        {
          id: "serbestbolge",
          ministry: "sanayi",
          effects: { money: -350, industry: 1, unemployment: -0.3 },
        },
        {
          id: "tarimihracat",
          ministry: "tarim",
          effects: { food: -60, money: 250 },
        },
        {
          id: "fuar",
          ministry: "disisleri",
          effects: { money: -150, relationAll: 3 },
        },
      ],
    },
    {
      id: "beyin",
      icon: "🎓",
      when: (s) => num(s.science) >= 150,
      options: [
        {
          id: "burs",
          ministry: "egitim",
          effects: { money: -300, science: 30 },
        },
        {
          id: "teknopark",
          ministry: "sanayi",
          effects: { money: -450, science: 15, industry: 1 },
        },
        {
          id: "vize",
          ministry: "icisleri",
          effects: { stability: -1, science: 20 },
        },
      ],
    },
    {
      id: "komsu",
      icon: "🧭",
      when: (s) => worstNeighbour(s) !== null,
      options: [
        {
          id: "muzakere",
          ministry: "disisleri",
          effects: { money: -150, worstRelation: 12 },
        },
        {
          id: "sinir",
          ministry: "savunma",
          effects: { money: -250, stability: 3 },
        },
        {
          id: "baski",
          ministry: "hazine",
          effects: { money: 120, worstRelation: -6 },
        },
      ],
    },
    {
      id: "yaslanma",
      icon: "🧓",
      when: (s) => num(s.day) >= 45 && num(s.society?.fertility, 9) < 1.9,
      options: [
        {
          id: "aile",
          ministry: "calisma",
          effects: { money: -300, stability: 3 },
        },
        {
          id: "yaslibakim",
          ministry: "saglik",
          effects: { money: -250, life: 0.3, stability: 1 },
        },
        {
          id: "gocmen",
          ministry: "icisleri",
          effects: { stability: -2, industry: 1, unemployment: 0.3 },
        },
      ],
    },
    {
      id: "sehir",
      icon: "🏙",
      when: (s) => num(s.day) >= 60 && num(s.stability, 50) >= 50,
      options: [
        {
          id: "metro",
          ministry: "ulasim",
          effects: { money: -400, stability: 2, industry: 1 },
        },
        {
          id: "konut",
          ministry: "calisma",
          effects: { money: -350, stability: 4 },
        },
        {
          id: "akillisehir",
          ministry: "egitim",
          effects: { money: -300, science: 25 },
        },
      ],
    },
  ];

  // Krizler sırayla öncelik alır; geri kalan konular arasından en uzun
  // süredir gelmeyen seçilir (0.20.0), aynı kartlar sırayla dönmesin.
  const CRISES = ["savas", "istikrar", "gida", "butce"];

  // Savaşta olmayan, ilişkisi en düşük (20'nin altı) ülke.
  function worstNeighbour(state) {
    let worst = null;
    for (const rel of state?.diplomacy ?? []) {
      if (!isRecord(rel) || num(rel.relation, 50) >= 20) continue;
      if (data.diplomacy?.atWar?.(state, rel.countryId)) continue;
      if (!worst || num(rel.relation) < num(worst.relation)) worst = rel;
    }
    return worst;
  }

  // ------------------------------------------------------------ DURUM
  function fresh() {
    return {
      card: null,
      lastCardDay: 0,
      lastIssue: {},
      timed: [],
      history: [],
    };
  }

  function normalizeState(state) {
    if (!isRecord(state)) return state;
    const c = isRecord(state.council) ? state.council : {};
    const ids = ISSUES.map((i) => i.id);
    const out = fresh();
    out.lastCardDay = Math.max(0, num(c.lastCardDay));
    if (isRecord(c.lastIssue))
      for (const [k, v] of Object.entries(c.lastIssue))
        if (ids.includes(k) && Number.isFinite(v)) out.lastIssue[k] = v;
    if (
      isRecord(c.card) &&
      ids.includes(c.card.issue) &&
      Number.isFinite(c.card.until)
    )
      out.card = {
        issue: c.card.issue,
        day: num(c.card.day),
        until: c.card.until,
      };
    if (Array.isArray(c.timed))
      out.timed = c.timed
        .filter(
          (t) =>
            isRecord(t) &&
            ["inflation", "food", "loan"].includes(t.kind) &&
            Number.isFinite(t.value) &&
            Number.isFinite(t.until),
        )
        .slice(0, 20)
        .map((t) => ({ kind: t.kind, value: t.value, until: t.until }));
    if (Array.isArray(c.history))
      out.history = c.history
        .filter((h) => isRecord(h) && ids.includes(h.issue))
        .slice(-20);
    state.council = out;
    return state;
  }

  function ensure(state) {
    if (!isRecord(state)) return null;
    if (!isRecord(state.council)) normalizeState(state);
    return state.council;
  }

  function issueById(id) {
    return ISSUES.find((i) => i.id === id) ?? null;
  }

  // Seçeneği getiren bakan: atanmışsa adı, değilse bakanlık.
  function presenter(state, ministryId) {
    const candidateId = data.ministers?.ministerOf?.(state, ministryId);
    const candidate = candidateId
      ? (state.cabinet?.pool ?? []).find((c) => c?.id === candidateId)
      : null;
    return {
      ministry: ministryId,
      candidateId: candidate?.id ?? null,
      name: candidate ? `${candidate.firstName} ${candidate.lastName}` : null,
    };
  }

  // ------------------------------------------------------------ ZAMANA YAYILAN
  function inflationAdj(state) {
    const c = state?.council;
    if (!isRecord(c) || !Array.isArray(c.timed)) return 0;
    const day = num(state.day, 1);
    let total = 0;
    for (const t of c.timed)
      if (t.kind === "inflation" && day < t.until) total += t.value;
    return r2(total);
  }

  function tickTimed(state, out) {
    const c = ensure(state);
    const day = num(state.day, 1);
    for (const t of c.timed) {
      if (day >= t.until) continue;
      if (t.kind === "food") {
        state.food = Math.min(999, num(state.food) + t.value);
        out.food = r2(num(out.food) + t.value);
      } else if (t.kind === "loan") {
        const paid = Math.min(t.value, Math.max(0, num(state.money)));
        state.money = r2(num(state.money) - paid);
        if (paid > 0) data.centralBank?.record?.(state, "borc", -paid);
        out.repaid = r2(num(out.repaid) + paid);
      }
    }
    const before = c.timed.length;
    c.timed = c.timed.filter((t) => day < t.until);
    if (c.timed.length < before) out.ended = before - c.timed.length;
  }

  // ------------------------------------------------------------ KART
  function maybeOpen(state, out) {
    const c = ensure(state);
    const day = num(state.day, 1);
    if (c.card) {
      if (day >= c.card.until) {
        state.stability = clamp(
          num(state.stability, 50) - lapsePenaltyOf(state),
          0,
          100,
        );
        out.events.push({ kind: "lapsed", issue: c.card.issue });
        c.history.push({ day, issue: c.card.issue, option: null });
        if (c.history.length > 20) c.history.shift();
        c.card = null;
      }
      return;
    }
    // 0.24.0 — kartlar arası 20–30 gün (eskiden tam 25; konu da sabit sırayla
    // geliyordu, oyuncu bir sonrakini tahmin edebiliyordu).
    const gap = CFG.gap + ((Math.abs(num(c.lastCardDay)) * 13) % 11) - 5;
    if (day < CFG.firstDay || day - c.lastCardDay < gap) return;
    const ready = ISSUES.filter(
      (issue) =>
        day - num(c.lastIssue[issue.id], -999) >= CFG.issueCooldown &&
        issue.when(state),
    );
    const crisis = ready.find((issue) => CRISES.includes(issue.id));
    // Kriz yoksa en uzun süredir gelmeyen üç konudan biri seçilir.
    const oldest = [...ready]
      .sort(
        (a, b) => num(c.lastIssue[a.id], -999) - num(c.lastIssue[b.id], -999),
      )
      .slice(0, 3);
    const pick =
      crisis ??
      (oldest.length
        ? oldest[(day * 7 + c.history.length) % oldest.length]
        : null);
    for (const issue of pick ? [pick] : []) {
      c.card = { issue: issue.id, day, until: day + CFG.waits };
      c.lastCardDay = day;
      c.lastIssue[issue.id] = day;
      out.events.push({ kind: "card", issue: issue.id });
      return;
    }
  }

  function apply(state, effects) {
    const applied = {};
    const add = (key, value, min = 0, max = Infinity) => {
      state[key] = clamp(num(state[key]) + value, min, max);
      applied[key] = value;
    };
    if (effects.money) {
      state.money = r2(Math.max(0, num(state.money) + effects.money));
      // 0.82.0 — madde 89: kabine kararı tek satırda, "Kabine
      // kararları"nda (eskiden giderler "Yatırımlar"a yazılıyor, arayüzün
      // sarmalayıcısı aynı tutarı bir kez daha sayıyordu).
      data.centralBank?.record?.(state, "kabine", effects.money);
      applied.money = effects.money;
    }
    if (effects.stability) add("stability", effects.stability, 0, 100);
    if (effects.food) add("food", effects.food, 0, 999);
    if (effects.science) add("science", effects.science);
    if (effects.industry) add("industry", effects.industry);
    const day = num(state.day, 1);
    const c = ensure(state);
    if (effects.inflation)
      c.timed.push({
        kind: "inflation",
        value: effects.inflation.add,
        until: day + effects.inflation.days,
      });
    if (effects.foodDaily)
      c.timed.push({
        kind: "food",
        value: effects.foodDaily.add,
        until: day + effects.foodDaily.days + 1,
      });
    if (effects.loan) {
      const { amount, days, rate } = effects.loan;
      state.money = r2(num(state.money) + amount);
      data.centralBank?.record?.(state, "kabine", amount);
      c.timed.push({
        kind: "loan",
        value: r2((amount * rate) / days),
        // Taksitler ertesi gün başlar: tam "days" kez ödenir.
        until: day + days + 1,
      });
      applied.loan = { amount, total: r2(amount * rate), days };
    }
    if (effects.unemployment) {
      const w = data.worldEcon?.countryOf?.(state, playerIso(state));
      if (w) {
        w.unemployment = Math.max(
          0,
          num(w.unemployment) + effects.unemployment,
        );
        applied.unemployment = effects.unemployment;
      }
    }
    if (effects.life && isRecord(state.society)) {
      state.society.life = r2(num(state.society.life) + effects.life);
      applied.life = effects.life;
    }
    if (effects.recruit) {
      const mil = data.worldMil?.ensure?.(state);
      if (mil) {
        const n = Math.round(num(mil.ground) * effects.recruit);
        mil.ground = num(mil.ground) + n;
        mil.active = data.worldMil.totalForces(mil);
        data.army?.reinforce?.(state, { ground: n });
        applied.recruit = n;
      }
    }
    if (effects.relationAll) {
      for (const rel of state.diplomacy ?? []) {
        if (!isRecord(rel) || data.diplomacy?.atWar?.(state, rel.countryId))
          continue;
        rel.relation = clamp(num(rel.relation) + effects.relationAll, 0, 100);
      }
      applied.relationAll = effects.relationAll;
    }
    if (effects.worstRelation) {
      const rel = worstNeighbour(state);
      if (rel) {
        rel.relation = clamp(num(rel.relation) + effects.worstRelation, 0, 100);
        applied.worstRelation = effects.worstRelation;
        applied.worstCountry = rel.countryId;
      }
    }
    if (effects.enemyRelation) {
      const lw = longestWar(state)?.war;
      const iso = playerIso(state);
      const enemyId = lw
        ? lw.attacker.iso === iso
          ? lw.defender.countryId
          : lw.attacker.countryId
        : null;
      const rel = state.diplomacy?.find((d) => d.countryId === enemyId);
      if (rel) {
        rel.relation = clamp(num(rel.relation) + effects.enemyRelation, 0, 100);
        applied.enemyRelation = effects.enemyRelation;
      }
    }
    return applied;
  }

  // Oyuncunun seçimi.
  function choose(state, optionId) {
    const c = ensure(state);
    if (!c?.card) return { ok: false, error: "none" };
    if (state.ended) return { ok: false, error: "ended" };
    const issue = issueById(c.card.issue);
    const option = issue.options.find((o) => o.id === optionId);
    if (!option) return { ok: false, error: "option" };
    const effects = effectsOf(state, option);
    const cost = -Math.min(0, num(effects.money));
    if (num(state.money) < cost) return { ok: false, error: "money", cost };
    const applied = apply(state, effects);
    // Önerisi seçilen bakanın sadakati artar, diğerlerininki düşer.
    for (const o of issue.options) {
      const p = presenter(state, o.ministry);
      const cand = p.candidateId
        ? state.cabinet.pool.find((x) => x.id === p.candidateId)
        : null;
      if (!cand) continue;
      cand.loyalty = clamp(
        num(cand.loyalty) + (o.id === option.id ? 3 : -2),
        0,
        100,
      );
    }
    const day = num(state.day, 1);
    c.history.push({ day, issue: issue.id, option: option.id });
    if (c.history.length > 20) c.history.shift();
    c.card = null;
    return {
      ok: true,
      issue,
      option,
      effects,
      applied,
      by: presenter(state, option.ministry),
    };
  }

  function tickDaily(state) {
    if (!isRecord(state) || state.ended) return null;
    ensure(state);
    const out = { events: [] };
    tickTimed(state, out);
    maybeOpen(state, out);
    return out;
  }

  function snapshot(state) {
    if (!isRecord(state)) return null;
    const c = ensure(state);
    const day = num(state.day, 1);
    const card = c.card
      ? (() => {
          const issue = issueById(c.card.issue);
          return {
            issue: issue.id,
            icon: issue.icon,
            left: Math.max(0, c.card.until - day),
            lapsePenalty: lapsePenaltyOf(state),
            line:
              issue.id === "butce"
                ? budgetLine(state)
                : issue.id === "yatirim"
                  ? investLine(state)
                  : null,
            options: issue.options.map((o) => {
              const effects = effectsOf(state, o);
              return {
                id: o.id,
                effects,
                cost: -Math.min(0, num(effects.money)),
                ...presenter(state, o.ministry),
              };
            }),
          };
        })()
      : null;
    return {
      card,
      timed: c.timed.map((t) => ({ ...t, left: Math.max(0, t.until - day) })),
      inflationAdj: inflationAdj(state),
      history: c.history.slice(-5),
    };
  }

  data.council = {
    CFG,
    ISSUES,
    normalizeState,
    ensure,
    issueById,
    presenter,
    effectsOf,
    lapsePenaltyOf,
    budgetLine,
    investLine,
    inflationAdj,
    choose,
    tickDaily,
    snapshot,
  };
})(globalThis);
