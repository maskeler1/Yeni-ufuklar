"use strict";

// FAZ5 — Ticaret rotaları / lojistik: ticaret anlaşması rota kurar,
// rota kesilince kaynak akışı durur. Savaşta otomatik kesilir; koruma
// (¤100) savaş boyunca yarı akış sağlar, normal açma savaşta kapalıdır.
(function (global) {
  const data = global.YeniUfuklarData || (global.YeniUfuklarData = {});

  const PROTECT_COST = 100;

  const isRecord = (value) =>
    value !== null && typeof value === "object" && !Array.isArray(value);
  const t = (key) => (data.i18n ? data.i18n.t(key) : key);

  function atWar(state, countryId) {
    const relation = state?.diplomacy?.find(
      (entry) => entry.countryId === countryId,
    );
    if (!relation || !data.war) return false;
    return data.war.cooldownRemaining(relation, state.day ?? 1) > 0;
  }

  function findRoute(state, countryId) {
    if (!Array.isArray(state?.routes)) return null;
    return state.routes.find((route) => route.countryId === countryId) ?? null;
  }

  function sanitizeRoutes(list, state) {
    if (!Array.isArray(list)) return [];
    return list
      .filter(
        (route) =>
          isRecord(route) &&
          typeof route.countryId === "string" &&
          route.countryId.length <= 40,
      )
      .map((route) => ({
        countryId: route.countryId,
        active: route.active !== false,
        protected: route.protected === true,
        warCut: route.warCut === true,
      }))
      .filter(
        (route) =>
          !state ||
          !Array.isArray(state.diplomacy) ||
          state.diplomacy.some(
            (entry) =>
              entry.countryId === route.countryId && entry.trade === true,
          ),
      )
      .slice(0, 20);
  }

  function normalizeState(state) {
    if (!isRecord(state)) return state;
    state.routes = sanitizeRoutes(state.routes, state);
    // Eski kayıtlar: ticaret var, rota yok → tam akışlı rota kur.
    if (Array.isArray(state.diplomacy)) {
      for (const entry of state.diplomacy) {
        if (entry.trade && !findRoute(state, entry.countryId)) {
          state.routes.push({
            countryId: entry.countryId,
            active: true,
            protected: false,
            warCut: false,
          });
        }
      }
    }
    return state;
  }

  function ensure(state, countryId) {
    if (!isRecord(state)) return null;
    if (!Array.isArray(state.routes)) state.routes = [];
    let route = findRoute(state, countryId);
    if (!route) {
      route = {
        countryId,
        active: true,
        protected: false,
        warCut: false,
      };
      state.routes.push(route);
    } else {
      route.active = true;
      route.protected = false;
      route.warCut = false;
    }
    return route;
  }

  function cut(state, countryId, options = {}) {
    const route = findRoute(state, countryId);
    if (!route || !route.active) return { ok: false, reason: "none" };
    route.active = false;
    route.protected = false;
    route.warCut = options.warCut === true;
    return { ok: true, route };
  }

  function open(state, countryId) {
    const route = findRoute(state, countryId);
    if (!route) return { ok: false, error: t("route.errNoTrade") };
    if (atWar(state, countryId)) return { ok: false, error: t("route.errWar") };
    route.active = true;
    route.protected = false;
    route.warCut = false;
    return { ok: true };
  }

  function protect(state, countryId) {
    const route = findRoute(state, countryId);
    if (!route) return { ok: false, error: t("route.errNoTrade") };
    if (!atWar(state, countryId))
      return { ok: false, error: t("route.errNoWar") };
    const cost = data.config?.price
      ? data.config.price(state, PROTECT_COST)
      : PROTECT_COST;
    if (state.money < cost) return { ok: false, error: t("route.errMoney") };
    state.money -= cost;
    route.active = true;
    route.protected = true;
    return { ok: true, toast: t("route.protectedToast") };
  }

  // Akış çarpanı: rota yoksa (eski kayıt) tam, aktif1, korumalı0.5, kesik0.
  function flowFactor(state, countryId) {
    const route = findRoute(state, countryId);
    if (!route) return 1;
    if (route.protected) return 0.5;
    return route.active ? 1 : 0;
  }

  data.routes = {
    PROTECT_COST,
    atWar,
    findRoute,
    sanitizeRoutes,
    normalizeState,
    ensure,
    cut,
    open,
    protect,
    flowFactor,
  };
})(globalThis);
