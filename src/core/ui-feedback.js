"use strict";

// v0.7 — Arayüz geri bildirimi: kaynak değişim yönü ve sol menüdeki
// bekleyen iş sayıları. Saf işlevler; DOM'a dokunmaz (render.js kullanır).
(function (global) {
  const data = global.YeniUfuklarData || (global.YeniUfuklarData = {});

  // Küçük kayan nokta oynamaları "değişti" sayılmaz.
  const EPSILON = 1e-6;

  function changeDirection(previous, next) {
    if (!Number.isFinite(previous) || !Number.isFinite(next)) return null;
    if (next - previous > EPSILON) return "up";
    if (previous - next > EPSILON) return "down";
    return null;
  }

  // Rozet metni: 0 → boş (rozet gizlenir), 10 ve üstü → "9+".
  function badgeText(count) {
    const n = Math.max(0, Math.floor(Number(count) || 0));
    if (n === 0) return "";
    return n > 9 ? "9+" : String(n);
  }

  // Devlet: bekleyen dönüş kararları. Kayıtlar: Kayıtlar grubu en son
  // açıldığından beri gelen uyarılar.
  function tabCounts(state, alertTotal, alertsSeen) {
    const decisions = Array.isArray(state?.pendingDecisions)
      ? state.pendingDecisions.length
      : 0;
    const total = Math.max(0, Math.floor(Number(alertTotal) || 0));
    const seen = Math.max(0, Math.floor(Number(alertsSeen) || 0));
    // Çözülmeyen isyan da Devlet grubunda bekleyen bir karardır.
    const unrest = state?.unrest?.active ? 1 : 0;
    // 0.19.0: kabine kararı, bakan önerileri, teşvik önerisi ve boş
    // bakanlıklar da Devlet sekmesinde bekleyen iştir (oyuncu haritadayken
    // görmüyordu; kabine kararlarının süresi sessizce doluyordu).
    const cabinetCard = state?.council?.card ? 1 : 0;
    let proposals;
    try {
      // 0.21.0 — rozet yalnız hazinenin yettiği önerileri sayar.
      const money = Number(state?.money) || 0;
      proposals =
        data.ministers
          ?.pendingProposals?.(state)
          ?.filter((p) => money >= (Number(p?.cost) || 0)).length ?? 0;
    } catch {
      proposals = 0;
    }
    const incentive = state?.society?.proposal ? 1 : 0;
    // 0.0.0-a19 — Normal'de danışmanın acil gıda önerisi.
    const foodOffer = state?.foodOffer?.open && !state.ended ? 1 : 0;
    // 0.20.0: başka ülkelerin yardım istekleri de Devlet > Toplum'da bekler;
    // cevapsız kalınca ilişki düşer.
    const requests = Array.isArray(state?.society?.requests)
      ? state.society.requests.length
      : 0;
    const emptyMinistry =
      state?.cabinet && (data.ambitions?.emptyMinistries?.(state) ?? 0) > 0
        ? 1
        : 0;
    return {
      devlet:
        decisions +
        unrest +
        cabinetCard +
        proposals +
        incentive +
        foodOffer +
        requests +
        emptyMinistry,
      kayitlar: Math.max(0, total - Math.min(seen, total)),
    };
  }

  data.uiFeedback = { changeDirection, badgeText, tabCounts };
})(globalThis);
