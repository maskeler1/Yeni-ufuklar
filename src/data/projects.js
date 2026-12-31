"use strict";

(function (global) {
  const data = global.YeniUfuklarData || (global.YeniUfuklarData = {});
  // 0.83.0 — limanın ilk ihracat ödülünün bedele oranı tavanı.
  const PORT_REWARD_SHARE = 90 / 260;
  const projects = {
    industry: {
      name: { tr: "Sanayi bölgesi", en: "Industrial zone" },
      symbol: "↗",
      money: 240,
      apply: (state) => {
        state.industry += 1;
      },
    },
    // Savunma sanayii (eski "Enerji santrali"; kimlik kayıt uyumu için
    // "power" kaldı). Askerî gücü artırır; enerji kaynağı oyundan çıktı.
    power: {
      name: { tr: "Savunma sanayii", en: "Defense industry" },
      symbol: "⛨",
      money: 180,
      apply: (state) => {
        state.power += 1;
      },
    },
    farm: {
      name: { tr: "Akıllı tarım", en: "Smart farming" },
      symbol: "✳",
      money: 160,
      apply: (state) => {
        state.farms += 1;
      },
    },
    lab: {
      name: { tr: "Araştırma merkezi", en: "Research center" },
      symbol: "⌬",
      money: 280,
      apply: (state) => {
        state.labs += 1;
      },
    },
    // Madde6 — yeni yatırım türleri
    // 0.91.0 — madde 31, V7: yatırımların teknoloji katkısı (Yazılım
    // vadisi, Veri merkezi, Uydu üssü) 90 günde en çok +1. Eskiden her
    // kurulum +1 idi; parayla teknoloji almak bilim yolundan çok hızlıydı
    // (420'ye 2.649. günde, 5,86 milyon bilim kullanılmadan). Yalnız
    // teknoloji veren Yazılım vadisi beklemede kurulamaz; ötekiler
    // laboratuvar/savunma payını yine verir.
    tech: {
      name: { tr: "Yazılım vadisi", en: "Software valley" },
      symbol: "⌘",
      money: 300,
      techOnly: true,
      apply: (state) => {
        gainInvestTech(state);
      },
    },
    port: {
      name: { tr: "İhracat limanı", en: "Export port" },
      symbol: "⚓",
      money: 260,
      // 0.83.0 — ilk ihracat ödülü fiyat ölçeğiyle (eskiden sabit +90).
      // İstikrar katkısı artık burada değil, yatırımın haftalık sınırında
      // ve liman sayısıyla azalarak verilir (actions.js invest); kalıcı
      // geliri ticaret ortağı başınadır (app/core.js portTradeFactor).
      // Ödül, ödenen bedelin sayı çarpanından arındırılmış payının en çok
      // %35'i (90 / 260): erken oyunda bedel henüz gelirle büyümezken
      // ölçekli ödül bedeli aşıp para basmasın; liman çoğaldıkça ödül de
      // azalır. `paid` ve `built` verilmezse (eski çağrı) yalnız price(90).
      apply: (state, paid, built) => {
        const price = data.config?.price;
        let reward = Number(
          typeof price === "function" ? price(state, 90) : 90,
        );
        if (!Number.isFinite(reward) || reward < 0) reward = 90;
        const cost = Number(paid);
        if (Number.isFinite(cost) && cost >= 0) {
          const mult = Number(data.config?.projectCostMultiplier?.(built)) || 1;
          reward = Math.min(
            reward,
            Math.round((cost * PORT_REWARD_SHARE) / Math.max(1, mult)),
          );
        }
        state.money = (state.money ?? 0) + reward;
      },
    },
    // 0.29.0 — çağ yatırımları (çağa gelince açılır).
    datacenter: {
      name: { tr: "Veri merkezi", en: "Data centre" },
      symbol: "▦",
      money: 360,
      era: "dijital",
      apply: (state) => {
        gainInvestTech(state);
        state.labs = (state.labs ?? 0) + 1;
      },
    },
    satellite: {
      name: { tr: "Uydu üssü", en: "Satellite base" },
      symbol: "✦",
      money: 420,
      era: "uzay",
      apply: (state) => {
        gainInvestTech(state);
        state.power = (state.power ?? 0) + 1;
      },
    },
    // 0.0.0-a27 — Ö27: Yapay zekâ çağının yatırımı. İki sanayi bölgesi
    // kadar üretim; teknoloji vermez (V7 tavanı aynen kalır). Bedeli
    // `app/core.js` projectCost'ta gelire bağlı, geri dönüşü en çok
    // SMART_FACTORY_PAYBACK_MAX gün.
    smartfactory: {
      name: { tr: "Akıllı fabrika", en: "Smart factory" },
      symbol: "⚙",
      money: 480,
      era: "yapayzeka",
      industry: 2,
      apply: (state) => {
        state.industry = (Number(state.industry) || 0) + 2;
      },
    },
  };
  data.projects = projects;

  // 0.91.0 — yatırımdan gelen teknolojinin son günü
  // `state.investTechDay`; alan yoksa (eski kayıt) beklemez.
  const INVEST_TECH_DAYS = 90;
  function techWaitLeft(state) {
    if (!state || typeof state !== "object") return 0;
    const last = Number(state.investTechDay);
    if (state.investTechDay === null || !Number.isFinite(last)) return 0;
    const day = Number.isFinite(state.day) ? state.day : 1;
    return Math.max(0, Math.ceil(last + INVEST_TECH_DAYS - day));
  }
  function gainInvestTech(state) {
    if (techWaitLeft(state) > 0) return false;
    state.tech = (Number(state.tech) || 0) + 1;
    state.investTechDay = Number.isFinite(state.day) ? state.day : 1;
    return true;
  }
  // Kurulamayan bekleme: yalnız teknoloji veren yatırımda.
  function waitLeft(state, id) {
    return projects[id]?.techOnly ? techWaitLeft(state) : 0;
  }
  function normalizeState(state) {
    if (!state || typeof state !== "object") return state;
    const day = Number(state.investTechDay);
    state.investTechDay =
      state.investTechDay === null || !Number.isFinite(day)
        ? null
        : Math.max(0, Math.floor(day));
    return state;
  }
  data.projectRules = {
    INVEST_TECH_DAYS,
    techWaitLeft,
    gainInvestTech,
    waitLeft,
    normalizeState,
  };
})(globalThis);
