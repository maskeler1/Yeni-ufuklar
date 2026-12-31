"use strict";

// FAZ14 — Başlangıç senaryoları: kurulum menüsünden seçilir, oyun
// başlarken ülkenin başlangıç durumunu değiştirir (krizde ülke /
// zengin-istikrarsız). "Yok" normal başlatır.
(function (global) {
  const data = global.YeniUfuklarData || (global.YeniUfuklarData = {});

  const clamp = (value, min, max) =>
    Math.min(max, Math.max(min, Number.isFinite(value) ? value : min));
  // 0.0.0-a23 — madde 56 ve 88: senaryo satırı oyunun diliyle ve hazine
  // ülkenin parasıyla yazılır (eskiden EN'de de "İstikrar 86→61, hazine
  // 1000→800" çıkıyordu).
  const isEn = () => data.i18n?.getLang?.() === "en";
  const L = (tr, en) => (isEn() ? en : tr);
  const money = (state, v) => data.currency?.format?.(state, v) ?? String(v);
  const dec = (v) => (isEn() ? String(v) : String(v).replace(".", ","));

  const SCENARIOS = [
    {
      id: "none",
      apply: () => null,
    },
    {
      id: "kriz",
      apply: (state) => {
        const before = {
          stability: state.stability,
          money: state.money,
          food: state.food,
        };
        state.stability = clamp(state.stability - 25, 0, 100);
        state.money = Math.max(0, state.money - 200);
        state.food = Math.max(0, state.food - 60);
        if (state.factions && typeof state.factions === "object") {
          for (const key of Object.keys(state.factions)) {
            state.factions[key] = clamp(
              (state.factions[key] ?? 50) - 10,
              0,
              100,
            );
          }
        }
        return {
          id: "kriz",
          detail: L(
            `İstikrar ${before.stability}→${state.stability}, hazine ${money(state, before.money)}→${money(state, state.money)}, gıda ${before.food}→${state.food}; hizipler −10.`,
            `Stability ${before.stability}→${state.stability}, treasury ${money(state, before.money)}→${money(state, state.money)}, food ${before.food}→${state.food}; factions −10.`,
          ),
        };
      },
    },
    {
      id: "zengin",
      apply: (state) => {
        const beforeStability = state.stability;
        state.money += 1000;
        state.stability = clamp(state.stability - 30, 0, 100);
        return {
          id: "zengin",
          detail: L(
            `Hazine +${money(state, 1000)} (${money(state, state.money)}), istikrar ${beforeStability}→${state.stability}.`,
            `Treasury +${money(state, 1000)} (${money(state, state.money)}), stability ${beforeStability}→${state.stability}.`,
          ),
        };
      },
    },
  ];

  // 0.42.0 — senaryo düzenleyici (B14): başlangıç değerlerini, kriz
  // sıklığını ve rakiplerin gücünü oyuncu ayarlar; ayarlar kısa bir kodla
  // paylaşılır ("NOVA-SENARYO:" + base64).
  const CUSTOM_DEFAULTS = {
    treasury: 1,
    stability: 70,
    food: 150,
    factions: 50,
    rivals: 1,
    crisis: 1,
  };
  const CUSTOM_LIMITS = {
    treasury: [0.25, 4],
    // 0.44.0 — en alt değerler oynanabilir kalsın: istikrar 10 ile başlayan
    // oyun 8. günde ayaklanmayla bitiyordu.
    stability: [35, 100],
    food: [50, 600],
    factions: [35, 80],
    rivals: [0.6, 1.6],
    crisis: [0, 2],
  };
  const CODE_PREFIX = "NOVA-SENARYO:";
  function cleanCustom(input) {
    const out = { ...CUSTOM_DEFAULTS };
    if (!input || typeof input !== "object") return out;
    for (const [key, [lo, hi]] of Object.entries(CUSTOM_LIMITS)) {
      const v = Number(input[key]);
      if (Number.isFinite(v))
        out[key] = Math.round(clamp(v, lo, hi) * 100) / 100;
    }
    return out;
  }
  // Kodda yalnız ASCII (rakam ve JSON işaretleri) var; tarayıcı dışında da
  // çalışan küçük bir base64.
  const B64 =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  function toB64(text) {
    let out = "";
    for (let i = 0; i < text.length; i += 3) {
      const a = text.charCodeAt(i);
      const b = text.charCodeAt(i + 1);
      const c = text.charCodeAt(i + 2);
      const n = (a << 16) | ((b || 0) << 8) | (c || 0);
      out += B64[(n >> 18) & 63] + B64[(n >> 12) & 63];
      out += Number.isNaN(b) ? "=" : B64[(n >> 6) & 63];
      out += Number.isNaN(c) ? "=" : B64[n & 63];
    }
    return out;
  }
  function fromB64(code) {
    const clean = code.replace(/=+$/, "");
    if (/[^A-Za-z0-9+/]/.test(clean)) throw new Error("b64");
    let out = "";
    let bits = 0;
    let value = 0;
    for (const ch of clean) {
      value = (value << 6) | B64.indexOf(ch);
      bits += 6;
      if (bits >= 8) {
        bits -= 8;
        out += String.fromCharCode((value >> bits) & 255);
      }
    }
    return out;
  }
  function encode(params) {
    return CODE_PREFIX + toB64(JSON.stringify(cleanCustom(params)));
  }
  function decode(code) {
    const text = String(code ?? "").trim();
    if (!text.startsWith(CODE_PREFIX) || text.length > 400) return null;
    try {
      return cleanCustom(JSON.parse(fromB64(text.slice(CODE_PREFIX.length))));
    } catch {
      return null;
    }
  }
  function applyCustom(state, input) {
    const p = cleanCustom(input);
    state.money = Math.max(0, Math.round(state.money * p.treasury));
    state.stability = clamp(p.stability, 0, 100);
    state.food = clamp(p.food, 0, 999);
    if (state.factions && typeof state.factions === "object")
      for (const key of Object.keys(state.factions))
        state.factions[key] = clamp(p.factions, 0, 100);
    if (Array.isArray(state.rivals))
      for (const r of state.rivals)
        for (const key of ["money", "industry", "power", "labs", "tech"])
          if (Number.isFinite(r[key]))
            r[key] = Math.max(1, Math.round(r[key] * p.rivals));
    state.customScenario = p;
    return {
      id: "ozel",
      detail: L(
        `Hazine ×${dec(p.treasury)}, istikrar ${p.stability}, gıda ${p.food}, hizipler ${p.factions}, rakip gücü ×${dec(p.rivals)}, kriz sıklığı ×${dec(p.crisis)}.`,
        `Treasury ×${p.treasury}, stability ${p.stability}, food ${p.food}, factions ${p.factions}, rival strength ×${p.rivals}, crisis frequency ×${p.crisis}.`,
      ),
    };
  }
  // Kriz sıklığı çarpanı (config.crisisScale bunu da katar).
  function crisisFactor(state) {
    const v = Number(state?.customScenario?.crisis);
    return state?.scenario === "ozel" && Number.isFinite(v) ? v : 1;
  }

  function findScenario(id) {
    return SCENARIOS.find((scenario) => scenario.id === id) ?? null;
  }

  // 0.79.0 — yüklemede senaryo tanınıyor mu: listedekiler ve geçerli
  // ayarı olan "ozel" (madde 83). Eskiden "ozel" listede olmadığı için
  // kayıt açılınca "none"a dönüyor, kriz sıklığı ×2 → ×1 oluyordu.
  function isKnown(state) {
    const id = state?.scenario;
    if (typeof id !== "string") return false;
    if (id === "ozel")
      return (
        state.customScenario !== null &&
        typeof state.customScenario === "object" &&
        !Array.isArray(state.customScenario)
      );
    return Boolean(findScenario(id));
  }

  // Menüdeki "Senaryo: …" satırı için kısa ad ve (Özel'de) ayar özeti.
  function summary(state) {
    if (!isKnown(state) || state.scenario === "none") return null;
    if (state.scenario !== "ozel")
      return { id: state.scenario, crisis: null, rivals: null };
    const p = cleanCustom(state.customScenario);
    return { id: "ozel", crisis: p.crisis, rivals: p.rivals };
  }

  function apply(state, id, params) {
    if (!state || typeof state !== "object") return null;
    if (id === "ozel") {
      const outcome = applyCustom(state, params);
      state.scenario = "ozel";
      return outcome;
    }
    const scenario = findScenario(id);
    if (!scenario) return null;
    const outcome = scenario.apply(state);
    if (outcome) state.scenario = outcome.id;
    else state.scenario = "none";
    return outcome;
  }

  // 0.36.0 — senaryonun etkisi 3 yıl boyunca yavaşça söner. Eskiden yalnız
  // başlangıç değerlerini değiştiriyordu; "Krizde Ülke" Japonya 210. günde
  // istikrar %100'deydi.
  const LASTING_DAYS = 1095;
  const LASTING = {
    kriz: { income: -0.15, stability: -0.15, factions: -10 },
    zengin: { income: 0.1, stability: -0.2, factions: -8 },
  };
  function weight(state) {
    const day = Number(state?.day) || 1;
    return Math.max(0, 1 - day / LASTING_DAYS);
  }
  function lasting(state) {
    const fx = LASTING[state?.scenario];
    if (!fx) return null;
    const w = weight(state);
    return w > 0 ? { ...fx, w } : null;
  }
  function incomeFactor(state) {
    const fx = lasting(state);
    return fx ? 1 + fx.income * fx.w : 1;
  }
  function stabilityPressure(state) {
    const fx = lasting(state);
    return fx ? fx.stability * fx.w : 0;
  }
  function factionShift(state) {
    const fx = lasting(state);
    return fx ? fx.factions * fx.w : 0;
  }

  data.scenarios = {
    SCENARIOS,
    findScenario,
    isKnown,
    summary,
    apply,
    LASTING,
    LASTING_DAYS,
    CUSTOM_DEFAULTS,
    CUSTOM_LIMITS,
    CODE_PREFIX,
    cleanCustom,
    encode,
    decode,
    crisisFactor,
    incomeFactor,
    stabilityPressure,
    factionShift,
  };
})(globalThis);
