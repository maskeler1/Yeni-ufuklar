"use strict";

// FAZ C12 — Dünya haberleri:9 kategori, tarih/ülke/açıklama.
// **Eskiler silinmez** — her haber kalıcı olarak kroniğe yazılır
// (`chronicle.append`); `state.news` yalnız son haberlerin listesidir.
//
// Kaynak: oyunun gerçek durumundan türetilir (savaş, afet, isyan,
// diplomasi, ekonomi, ticaret, teknoloji, kültür, siyaset).
(function (global) {
  const data = global.YeniUfuklarData || (global.YeniUfuklarData = {});

  const NEWS_LIMIT = 60;
  const CHANCE = 0.55; // günde bir haber olasılığı
  const MIN_GAP = 1; // en az 1 günde bir haber
  const FILLER_GAP = 10; // durum satırları (hazine, petrol, uyum) en çok 10 günde bir

  const CATEGORIES = [
    {
      id: "ekonomi",
      icon: "💹",
      get label() {
        return data.i18n?.getLang?.() === "en" ? "Economy" : "Ekonomi";
      },
    },
    {
      id: "siyaset",
      icon: "🏛",
      get label() {
        return data.i18n?.getLang?.() === "en" ? "Politics" : "Siyaset";
      },
    },
    {
      id: "diplomasi",
      icon: "🤝",
      get label() {
        return data.i18n?.getLang?.() === "en" ? "Diplomacy" : "Diplomasi";
      },
    },
    {
      id: "savas",
      icon: "⚔",
      get label() {
        return data.i18n?.getLang?.() === "en" ? "War" : "Savaş";
      },
    },
    {
      id: "teknoloji",
      icon: "🔬",
      get label() {
        return data.i18n?.getLang?.() === "en" ? "Technology" : "Teknoloji";
      },
    },
    {
      id: "ticaret",
      icon: "📦",
      get label() {
        return data.i18n?.getLang?.() === "en" ? "Trade" : "Ticaret";
      },
    },
    {
      id: "dogal",
      icon: "🌍",
      get label() {
        return data.i18n?.getLang?.() === "en"
          ? "Natural Disaster"
          : "Doğal Afet";
      },
    },
    {
      id: "ic",
      icon: "📢",
      get label() {
        return data.i18n?.getLang?.() === "en" ? "Home Affairs" : "İç Gündem";
      },
    },
    {
      id: "kultur",
      icon: "🕌",
      get label() {
        return data.i18n?.getLang?.() === "en" ? "Culture" : "Kültür";
      },
    },
  ];

  const isRecord = (value) =>
    value !== null && typeof value === "object" && !Array.isArray(value);

  function countryNameOf(state, countryId) {
    if (!countryId) return "";
    if (countryId === state?.countryId) {
      const c = data.countries?.find?.((x) => x.id === countryId);
      return c?.shortName ?? countryId;
    }
    // 0.31.0: ad dile göre ülke verisinden (kayıttaki rakip adı Türkçe).
    const known = data.countries?.find?.((x) => x.id === countryId);
    if (known?.shortName) return known.shortName;
    const rival = (state?.rivals ?? []).find((r) => r.id === countryId);
    // Slug listesi (oynanabilir/rakip ülkeler) → kısa ad (dile göre).
    const slug = data.countries?.find?.((x) => x.id === countryId);
    if (slug) return slug.shortName ?? slug.name ?? countryId;
    if (rival?.name) return rival.name;
    // slug → ISO3 → dünya listesi (COUNTRIES bir dizi, anahtarı ISO3).
    const iso =
      data.war?.isoFor?.(countryId) ??
      (/^[A-Z]{3}$/.test(countryId) ? countryId : null);
    const w = iso ? data.world?.COUNTRIES?.find?.((x) => x.id === iso) : null;
    if (w)
      return data.i18n?.getLang?.() === "en"
        ? (w.shortName ?? w.name ?? countryId)
        : (w.nameTR ?? w.name ?? countryId);
    return countryId;
  }

  // 0.0.0-a6 — yalnız süren savaş (`phase: "active"`); biten savaş
  // (`phase: "ended"`) haber olmaz.
  function activeWarOf(state) {
    if (!Array.isArray(state?.wars)) return null;
    return state.wars.find((w) => isRecord(w) && w.phase === "active") ?? null;
  }

  function sideNameOf(state, side) {
    if (!isRecord(side)) return "?";
    return (
      countryNameOf(state, side.countryId) ||
      countryNameOf(state, side.iso) ||
      (typeof side.name === "string" && side.name) ||
      "?"
    );
  }

  function langOf() {
    try {
      return data.i18n?.getLang?.() ?? "tr";
    } catch {
      return "tr";
    }
  }

  // ------------------------------------------------------------- HABER ÜRET
  // Durum taraması: hangi kategoriler için haber var?
  // Her çağrı EN FAZLA1 haber üretir (günlük akış dengeli kalsın).
  function sources(state) {
    const out = [];
    if (!isRecord(state)) return out;

    //1) Savaş
    // 0.0.0-a6 — savaş kaydının gerçek alanları okunur (`phase`,
    // `attacker.countryId`, `defender.countryId`, `startDay`); eskiden
    // olmayan `peace`/`attackerId` alanlarına bakıldığı için biten savaş da
    // her gün "Savaş sürüyor: ? — ?" diye haber oluyordu.
    const war = activeWarOf(state);
    if (war) {
      const sideA = sideNameOf(state, war.attacker);
      const sideB = sideNameOf(state, war.defender);
      // Metin savaş boyunca aynı kalır ("200. günden beri"); böylece kronik
      // aynı haberi 30 gün içinde yeniden yazmaz (0.28.0 kuralı).
      const en = langOf() === "en";
      const dayText = Number.isFinite(war.startDay)
        ? en
          ? ` (since day ${war.startDay})`
          : ` (${war.startDay}. günden beri)`
        : "";
      out.push({
        category: "savas",
        countryId: war.attacker?.countryId ?? war.defender?.countryId ?? null,
        text: en
          ? `War continues: ${sideA} vs ${sideB}${dayText}.`
          : `Savaş sürüyor: ${sideA} — ${sideB}${dayText}.`,
      });
    }

    //2) Afet (C9) — doğrudan durumdan okunur (modül yüklenmemiş olsa da).
    const disaster =
      (Array.isArray(state.disaster?.reports)
        ? state.disaster.reports[0]
        : null) ?? data.disaster?.latestReport?.(state);
    if (disaster && state.day - (disaster.day ?? 0) <= 2) {
      out.push({
        category: "dogal",
        countryId: disaster.countryId,
        text:
          langOf() === "en"
            ? `${disaster.title} in ${disaster.city}: ${disaster.deaths} deaths, damage ${data.currency?.format(state, disaster.damage) ?? disaster.damage}.`
            : `${disaster.city} bölgesinde ${disaster.title}: ${disaster.deaths} ölü, ${data.currency?.format(state, disaster.damage) ?? disaster.damage} hasar.`,
      });
    }

    //3) İsyan / protesto (C8)
    const unrest = state.unrest?.active;
    if (unrest) {
      const type = data.unrest?.TYPES?.find((t) => t.id === unrest.type);
      out.push({
        category: "ic",
        countryId: state.countryId,
        text:
          langOf() === "en"
            ? `Protest ongoing: ${type?.title ?? "public movement"} (intensity ${unrest.severity}).`
            : `Protesto sürüyor: ${type?.title ?? "halk hareketi"} (şiddet ${unrest.severity}).`,
      });
    }

    //4) Diplomasi (C6) — güçlü ittifak / düşmanlık
    const dip = Array.isArray(state.diplomacy) ? state.diplomacy : [];
    // 0.25.0 — aynı müttefik her gün "ittifak teyit edildi" diye kroniğe
    // düşüyordu (726. ve 727. gün üst üste). Müttefikler sırayla, her biri en
    // çok 45 günde bir.
    const today = Number(state.day) || 0;
    const ally = dip
      .filter(
        (d) => d.alliance && !(today - (Number(d.allyNewsDay) || -1e6) < 45),
      )
      .sort(
        (a, b) => (Number(a.allyNewsDay) || 0) - (Number(b.allyNewsDay) || 0),
      )[0];
    const enemy = dip.find((d) => d.relation <= 10);
    if (ally) ally.allyNewsDay = today;
    if (ally) {
      const allyName = countryNameOf(state, ally.countryId) || ally.countryId;
      out.push({
        category: "diplomasi",
        countryId: ally.countryId,
        text:
          langOf() === "en"
            ? `Alliance confirmed with ${allyName}.`
            : `${allyName} ile ittifak teyit edildi.`,
      });
    } else if (enemy) {
      const enemyName =
        countryNameOf(state, enemy.countryId) || enemy.countryId;
      out.push({
        category: "diplomasi",
        countryId: enemy.countryId,
        text:
          langOf() === "en"
            ? `Relations with ${enemyName} hit a low (${enemy.relation}).`
            : `${enemyName} ile ilişkiler dibe vurdu (${enemy.relation}).`,
      });
    }

    //5) Ticaret (C6)
    const traders = dip.filter((d) => d.trade);
    if (traders.length) {
      out.push({
        category: "ticaret",
        countryId: traders[0].countryId,
        text:
          langOf() === "en"
            ? `Trade volume rising with ${traders.length} partners.`
            : `${traders.length} ortakla ticaret hacmi büyüyor.`,
      });
    }

    //6) Ekonomi — petrol fiyatı (C2 modülü varsa) + her zaman hazine
    const oil = data.worldEcon?.oilPrice?.(state);
    if (Number.isFinite(oil)) {
      out.push({
        filler: true,
        category: "ekonomi",
        countryId: null,
        text:
          langOf() === "en"
            ? `Oil priced at $${Math.round(oil)}/barrel.`
            : `Petrol varil başına $${Math.round(oil)}.`,
      });
    }
    if (Number.isFinite(state.money)) {
      out.push({
        filler: true,
        category: "ekonomi",
        countryId: state.countryId,
        text:
          langOf() === "en"
            ? `Treasury at ${data.currency?.format(state, state.money) ?? Math.round(state.money)}.`
            : `Hazine ${data.currency?.format(state, state.money) ?? Math.round(state.money)}.`,
      });
    }

    //7) Teknoloji — araştırılmış teknoloji sayısı
    const researched = Array.isArray(state.researched)
      ? state.researched.length
      : 0;
    if (researched > 0 && state.tech > 0) {
      out.push({
        filler: true,
        category: "teknoloji",
        countryId: state.countryId,
        text:
          langOf() === "en"
            ? `${researched} technologies researched; tech level ${state.tech}.`
            : `${researched} teknoloji araştırıldı; teknoloji seviyesi ${state.tech}.`,
      });
    }

    //8) Kültür (C7) — hoşgörü/uyum
    const faith = state.faith;
    if (faith && Number.isFinite(faith.harmony)) {
      out.push({
        filler: true,
        category: "kultur",
        countryId: state.countryId,
        text:
          langOf() === "en"
            ? `Social harmony at ${Math.round(faith.harmony)}/100, tolerance ${Math.round(faith.tolerance)}.`
            : `Toplumsal uyum ${Math.round(faith.harmony)}/100, hoşgörü ${Math.round(faith.tolerance)}.`,
      });
    }

    //9) Siyaset — istikrar / AI memnuniyeti
    if (Number.isFinite(state.stability)) {
      const sat = data.aiGoals?.report?.(state, state.countryId)?.satisfaction;
      out.push({
        filler: true,
        category: "siyaset",
        countryId: state.countryId,
        text:
          langOf() === "en"
            ? `Stability ${Math.round(state.stability)}/100${Number.isFinite(sat) ? `, public satisfaction ${sat}` : ""}.`
            : `İstikrar ${Math.round(state.stability)}/100${Number.isFinite(sat) ? `, halk memnuniyeti ${sat}` : ""}.`,
      });
    }

    return out;
  }

  // ------------------------------------------------------------------- TİK
  function tick(state, rng = Math.random) {
    if (!isRecord(state) || state.ended) return null;
    normalizeState(state);
    const day = Number.isFinite(state.day) ? state.day : 1;
    if (state.newsLastDay && day - state.newsLastDay < MIN_GAP) return null;
    if (rng() >= CHANCE) return null;

    const found = sources(state);
    // Durum satırları ("Hazine …", "Petrol …", "Toplumsal uyum …") gerçek
    // gelişmeleri itiyordu: gerçek haber varsa yalnız o seçilir; yoksa durum
    // satırı en çok FILLER_GAP günde bir yazılır.
    const real = found.filter((item) => !item.filler);
    const fillerDue =
      !Number.isFinite(state.newsFillerDay) ||
      day - state.newsFillerDay >= FILLER_GAP;
    // Değişmeyen durum satırı ("Toplumsal uyum 50/100 …") son haberlerde
    // aynısıyla zaten varsa tekrar yazılmaz.
    const recentTexts = new Set(
      (state.news ?? []).slice(0, 8).map((n) => n.text),
    );
    const fresh = found.filter(
      (item) => !(item.filler && recentTexts.has(item.text)),
    );
    const all = real.length ? real : fillerDue ? fresh : [];
    if (!all.length) return null;
    // Çeşitlilik: önce üretilenlerden rastgele birini seç.
    const pick = all[Math.floor(rng() * all.length) % all.length];
    if (pick.filler) state.newsFillerDay = day;
    const category =
      CATEGORIES.find((c) => c.id === pick.category) ?? CATEGORIES[0];
    const item = {
      id: `n-${day}-${Math.floor(rng() * 100000)}`,
      category: category.id,
      icon: category.icon,
      day,
      countryId: pick.countryId ?? null,
      countryName: pick.countryId ? countryNameOf(state, pick.countryId) : "",
      text: pick.text,
    };

    state.newsLastDay = day;
    state.news.unshift(item);
    state.news = state.news.slice(0, NEWS_LIMIT);

    // ESKİ HABERLER SİLİNMEZ: kalıcı olarak kroniğe yazılır.
    // 0.28.0: dolgu haberleri (petrol fiyatı, hazine) ve her gün aynı
    // ticaret haberi kroniğe yazılmaz; haber akışında görünmeye devam eder.
    const chronicle = data.chronicle;
    if (
      chronicle &&
      typeof chronicle.append === "function" &&
      !pick.filler &&
      category.id !== "ticaret"
    ) {
      chronicle.append(state, {
        type: "haber",
        title: `${category.icon} ${category.label}`,
        detail: `${item.countryName ? `${item.countryName} · ` : ""}${item.text}`,
      });
    }
    return item;
  }

  // ------------------------------------------------------------------ KAYIT
  function normalizeState(state) {
    if (!isRecord(state)) return state;
    state.news = Array.isArray(state.news)
      ? state.news.filter(
          (n) =>
            isRecord(n) &&
            typeof n.category === "string" &&
            CATEGORIES.some((c) => c.id === n.category) &&
            typeof n.text === "string",
        )
      : [];
    if (!Number.isInteger(state.newsLastDay) || state.newsLastDay < 0) {
      state.newsLastDay = 0;
    }
    return state;
  }

  data.news = {
    countryNameOf,
    NEWS_LIMIT,
    CHANCE,
    MIN_GAP,
    CATEGORIES,
    sources,
    activeWarOf,
    tick,
    normalizeState,
  };
})(globalThis);
