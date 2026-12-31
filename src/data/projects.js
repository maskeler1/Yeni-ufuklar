"use strict";

(function (global) {
  const data = global.YeniUfuklarData || (global.YeniUfuklarData = {});
  // 0.0.0-a12 — limanın ilk ihracat ödülünün bedele oranı tavanı.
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
    tech: {
      name: { tr: "Yazılım vadisi", en: "Software valley" },
      symbol: "⌘",
      money: 300,
      apply: (state) => {
        state.tech = (state.tech ?? 0) + 1;
      },
    },
    port: {
      name: { tr: "İhracat limanı", en: "Export port" },
      symbol: "⚓",
      money: 260,
      // 0.0.0-a12 — ilk ihracat ödülü fiyat ölçeğiyle (eskiden sabit +90).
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
        state.tech = (state.tech ?? 0) + 1;
        state.labs = (state.labs ?? 0) + 1;
      },
    },
    satellite: {
      name: { tr: "Uydu üssü", en: "Satellite base" },
      symbol: "✦",
      money: 420,
      era: "uzay",
      apply: (state) => {
        state.tech = (state.tech ?? 0) + 1;
        state.power = (state.power ?? 0) + 1;
      },
    },
  };
  data.projects = projects;
})(globalThis);
