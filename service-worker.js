"use strict";

// Güncelleme stratejisi (denetim P2): çevrimiçiysen ÖNCE AĞ — her yüklemede
// güncel HTML/JS gelir; çevrimdışıysan önbellek. Önbellek adı index.html
// içeriğinden türetilir: HTML değişince install yeni adla kurulur, activate
// eskisini siler (elle sürüm artışı gerekmez).
const CACHE_PREFIX = "yeni-ufuklar-static-";
const FALLBACK_CACHE = CACHE_PREFIX + "fallback";
const APP_ASSETS = [
  "./",
  "./index.html",
  "./styles.css",
  "./src/app/core.js",
  "./src/app/worldmap.js",
  "./src/app/render.js",
  "./src/app/actions.js",
  "./pwa.js",
  "./manifest.webmanifest",
  "./src/data/countries.js",
  "./src/data/world.js",
  "./src/data/leader-names.js",
  "./src/data/projects.js",
  "./src/data/research.js",
  "./src/data/regions.js",
  "./src/data/random-events.js",
  "./src/data/achievements.js",
  "./src/core/game-config.js",
  "./src/core/rival-ai.js",
  "./src/core/history.js",
  "./src/core/achievements.js",
  "./src/core/shortcuts.js",
  "./src/core/advisor.js",
  "./src/core/sfx.js",
  "./src/core/war.js",
  "./src/core/diplomacy.js",
  "./src/core/faith.js",
  "./src/core/unrest.js",
  "./src/core/disaster.js",
  "./src/core/daily.js",
  "./src/core/resource-trade.js",
  "./src/core/markets.js",
  "./src/core/central-bank.js",
  "./src/core/goods.js",
  "./src/core/seasons.js",
  "./src/core/mines.js",
  "./src/core/army.js",
  "./src/core/society.js",
  "./src/core/council.js",
  "./src/core/yearbook.js",
  "./src/core/postmortem.js",
  "./src/core/politics.js",
  "./src/core/stories.js",
  "./src/core/leaders.js",
  "./src/core/trade-deals.js",
  "./src/core/congress.js",
  "./src/core/goals.js",
  "./src/core/ambitions.js",
  "./src/core/quests.js",
  "./src/core/summits.js",
  "./src/core/rival-wars.js",
  "./src/core/ai-goals.js",
  "./src/core/news.js",
  "./src/core/save-validation.js",
  "./src/core/save-integrity.js",
  "./src/core/save-code.js",
  "./src/core/chronicle.js",
  "./src/core/alerts.js",
  "./src/core/ui-feedback.js",
  "./src/core/espionage.js",
  "./src/core/factions.js",
  "./src/core/taxes.js",
  "./src/core/laws.js",
  "./src/core/return-decisions.js",
  "./src/core/ministers.js",
  "./src/core/routes.js",
  "./src/core/crises.js",
  "./src/core/world-economy.js",
  "./src/core/world-military.js",
  "./src/core/theme.js",
  "./src/core/back-button.js",
  "./src/core/tutorial.js",
  "./src/core/currency.js",
  "./src/core/records.js",
  "./src/core/scenarios.js",
  "./src/core/telemetry.js",
  "./src/core/i18n.js",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/nova-logo.png",
];

let activeCacheName = null;

function hashText(text) {
  let hash = 0;
  for (let i = 0; i < text.length; i += 1)
    hash = (Math.imul(hash, 31) + text.charCodeAt(i)) | 0;
  return (hash >>> 0).toString(16);
}

async function computeCacheName() {
  try {
    const response = await fetch("./index.html", { cache: "no-store" });
    if (!response.ok) return FALLBACK_CACHE;
    return CACHE_PREFIX + hashText(await response.text());
  } catch (error) {
    return FALLBACK_CACHE;
  }
}

async function currentCacheName() {
  if (activeCacheName) return activeCacheName;
  const keys = await caches.keys();
  const existing = keys.filter((key) => key.startsWith(CACHE_PREFIX));
  if (existing.length === 1) {
    activeCacheName = existing[0];
    return activeCacheName;
  }
  activeCacheName = await computeCacheName();
  return activeCacheName;
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      activeCacheName = await computeCacheName();
      const cache = await caches.open(activeCacheName);
      await cache.addAll(APP_ASSETS);
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      if (!activeCacheName) activeCacheName = await computeCacheName();
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter(
            (key) => key.startsWith(CACHE_PREFIX) && key !== activeCacheName,
          )
          .map((key) => caches.delete(key)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (
    request.method !== "GET" ||
    new URL(request.url).origin !== self.location.origin
  )
    return;

  event.respondWith(
    (async () => {
      // Çevrimiçi: önce ağ (tazelik) + önbelleği arka planda güncelle.
      try {
        const response = await fetch(request);
        if (response.ok && response.type === "basic") {
          const copy = response.clone();
          const name = await currentCacheName();
          const cache = await caches.open(name);
          await cache.put(request, copy);
        }
        return response;
      } catch (error) {
        // Çevrimdışı: önbellek; navigasyonda index.html yedeği.
        const cached = await caches.match(request);
        if (cached) return cached;
        if (request.mode === "navigate") {
          const fallback = await caches.match("./index.html");
          if (fallback) return fallback;
        }
        throw error;
      }
    })(),
  );
});
