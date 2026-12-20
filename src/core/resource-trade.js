"use strict";

// Madde3 — ENERJİ VE GIDA İÇİN HARCAMA / İHRACAT YERİ
//
// Sorun: enerji ve gıda60-70. günde999 tavanına dayanıyor ve fazlası
// boşa gidiyordu (üretim tavana yığılıyordu).
//
// Çözüm (üç katman, kayıt şemasına dokunmadan):
//   1) STOK     — `STOCK_RESERVE` altındaki kısım dokunulmaz tampondur;
//                 yatırım, savaş ve şoklar için ayrılan rezervdir.
//   2) ORDU     — ordu bakımı (er + teçhizat) her gün stok fazlasından
//                 enerji ve gıda harcar; fazla yoksa harcama yapılmaz.
//   3) İHRACAT  — bakımdan artan fazlanın oyuncunun seçtiği payı
//                 (`state.exportShare`, varsayılan %100) her gün paraya
//                 çevrilir; kalan pay stokta birikir. İhracat
//                 geliri açık ticaret anlaşması sayısına göre artar
//                 (diplomasi → kaynak ekonomisi).
//
// Böylece üretim geç oyunda tavana yığmaz: fazla ya orduyu besler ya da
// hazineye nakde döner.
//
// Erişim: globalThis.YeniUfuklarData.resourceTrade

(function (global) {
  const data = global.YeniUfuklarData || (global.YeniUfuklarData = {});

  const RESOURCE_CAP = 999; // mevcut sert tavan (kayıt şemasıyla aynı)
  const STOCK_RESERVE = 600; // stok tamponu: altı ihracata/barağa çıkmaz

  // İhracat birim fiyatları (hazine). Enerji gıdadan değerlidir.
  const EXPORT_PRICE = { energy: 0.6, food: 0.4 };
  // Açık ticaret anlaşması başına ihracat geliri artışı.
  const TRADE_BONUS_PER_TREATY = 0.05;
  const MAX_TREATY_BONUS = 0.3;

  // Ordu bakımı: aktif personel başına günlük stok harcaması.
  // Fazla stoktan beslenir; stok tampona inerse bakım durur (kriz anında
  // önce cebir değil, ordu bakımı esnetilir).
  const ARMY_UPKEEP_ENERGY_DIVISOR = 60000; // ~194k er → ~3 enerji/gün
  const ARMY_UPKEEP_FOOD_DIVISOR = 50000; // ~194k er → ~3 gıda/gün

  // Madde-B — Oyuncu fazlanın ne kadarını satacağını seçer (kaynak başına).
  // Varsayılan %100: eski davranış (fazlanın tamamı ihracata gider).
  // Satılmayan fazla stokta kalır; stok yine 999 tavanını geçemez.
  const EXPORT_SHARE_STEPS = [0, 25, 50, 75, 100];
  const DEFAULT_EXPORT_SHARE = 100;

  const isRecord = (value) =>
    value !== null && typeof value === "object" && !Array.isArray(value);

  // Geçerli payı döndürür; tanımsız/bozuk değer varsayılana (%100) düşer.
  function normalizeShare(value) {
    const num = Number(value);
    return EXPORT_SHARE_STEPS.includes(num) ? num : DEFAULT_EXPORT_SHARE;
  }

  function exportShare(state, key) {
    const shares = isRecord(state?.exportShare) ? state.exportShare : null;
    return normalizeShare(shares ? shares[key] : undefined);
  }

  // Kayıttan/konsoldan gelen değeri temizler: yalnız bilinen adımlar kalır.
  function normalizeExportShare(value) {
    const source = isRecord(value) ? value : {};
    return {
      energy: normalizeShare(source.energy),
      food: normalizeShare(source.food),
    };
  }

  // Oyuncu seçimi: geçersiz kaynak/pay reddedilir (false döner).
  function setExportShare(state, key, value) {
    if (!isRecord(state) || (key !== "energy" && key !== "food")) return false;
    const num = Number(value);
    if (!EXPORT_SHARE_STEPS.includes(num)) return false;
    state.exportShare = normalizeExportShare(state.exportShare);
    state.exportShare[key] = num;
    return true;
  }

  // Açık ticaret anlaşmaları ihracatı güçlendirir (diplomasi bonusu).
  function tradeBonus(state) {
    const list = Array.isArray(state?.diplomacy) ? state.diplomacy : [];
    let treaties = 0;
    for (const entry of list) {
      if (entry && entry.trade) treaties += 1;
    }
    return Math.min(MAX_TREATY_BONUS, treaties * TRADE_BONUS_PER_TREATY);
  }

  function tradeTreatyCount(state) {
    const list = Array.isArray(state?.diplomacy) ? state.diplomacy : [];
    let count = 0;
    for (const entry of list) if (entry && entry.trade) count += 1;
    return count;
  }

  // Ordu bakımı: yalnız stok eşiğinin üstündeki fazladan harcar.
  function armyUpkeep(state) {
    const out = { energy: 0, food: 0 };
    if (!isRecord(state)) return out;
    const mil = isRecord(state.military) ? state.military : null;
    const active =
      mil && Number.isFinite(mil.active) ? Math.max(0, mil.active) : 0;
    if (active <= 0) return out;
    const wanted = {
      energy: Math.floor(active / ARMY_UPKEEP_ENERGY_DIVISOR),
      food: Math.floor(active / ARMY_UPKEEP_FOOD_DIVISOR),
    };
    for (const key of ["energy", "food"]) {
      const surplus = Math.max(0, (Number(state[key]) || 0) - STOCK_RESERVE);
      const used = Math.min(wanted[key], surplus);
      if (used > 0) state[key] -= used;
      out[key] = used;
    }
    return out;
  }

  // İhracat: bakımdan artan fazla, eşik üstünde kaldığı sürece paraya döner.
  function exportSurplus(state) {
    const out = { energy: 0, food: 0, money: 0 };
    if (!isRecord(state)) return out;
    const bonus = 1 + tradeBonus(state);
    for (const key of ["energy", "food"]) {
      const surplus = Math.max(0, (Number(state[key]) || 0) - STOCK_RESERVE);
      if (surplus <= 0) continue;
      // Fazlanın oyuncunun seçtiği payı ihracata gider (varsayılan %100).
      const units = Math.floor((surplus * exportShare(state, key)) / 100);
      if (units <= 0) continue;
      state[key] -= units;
      out[key] = units;
      out.money += Math.floor(units * EXPORT_PRICE[key] * bonus);
    }
    return out;
  }

  // Günlük çözüm: önce ordu bakımı, sonra ihracat.
  function settle(state) {
    if (!isRecord(state) || state.ended) {
      return {
        energy: 0,
        food: 0,
        money: 0,
        upkeep: { energy: 0, food: 0 },
        exported: { energy: 0, food: 0 },
        bonus: 0,
      };
    }
    const upkeep = armyUpkeep(state);
    const exported = exportSurplus(state);
    return {
      energy: upkeep.energy + exported.energy,
      food: upkeep.food + exported.food,
      money: exported.money,
      upkeep,
      exported,
      bonus: tradeBonus(state),
    };
  }

  // Arayüz/bildirim metni için durum özeti.
  function snapshot(state) {
    if (!isRecord(state)) return null;
    return {
      reserve: STOCK_RESERVE,
      cap: RESOURCE_CAP,
      energy: Number(state.energy) || 0,
      food: Number(state.food) || 0,
      tradeTreaties: tradeTreatyCount(state),
      bonus: tradeBonus(state),
      energyAboveReserve: Math.max(
        0,
        (Number(state.energy) || 0) - STOCK_RESERVE,
      ),
      foodAboveReserve: Math.max(0, (Number(state.food) || 0) - STOCK_RESERVE),
      share: normalizeExportShare(state.exportShare),
    };
  }

  data.resourceTrade = {
    RESOURCE_CAP,
    STOCK_RESERVE,
    EXPORT_PRICE,
    TRADE_BONUS_PER_TREATY,
    MAX_TREATY_BONUS,
    ARMY_UPKEEP_ENERGY_DIVISOR,
    ARMY_UPKEEP_FOOD_DIVISOR,
    EXPORT_SHARE_STEPS,
    DEFAULT_EXPORT_SHARE,
    exportShare,
    normalizeExportShare,
    setExportShare,
    tradeBonus,
    tradeTreatyCount,
    armyUpkeep,
    exportSurplus,
    settle,
    snapshot,
  };
})(globalThis);
