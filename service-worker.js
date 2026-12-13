"use strict";

const CACHE_NAME = "yeni-ufuklar-static-v1";
const APP_ASSETS = [
  "./",
  "./index.html",
  "./styles.css",
  "./src/app/core.js",
  "./src/app/render.js",
  "./src/app/actions.js",
  "./pwa.js",
  "./manifest.webmanifest",
  "./src/data/countries.js",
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
  "./src/core/save-validation.js",
  "./src/core/i18n.js",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_ASSETS)),
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter(
              (key) => key.startsWith("yeni-ufuklar-") && key !== CACHE_NAME,
            )
            .map((key) => caches.delete(key)),
        ),
      ),
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (
    request.method !== "GET" ||
    new URL(request.url).origin !== self.location.origin
  )
    return;

  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request)
        .then((response) => {
          if (response.ok && response.type === "basic") {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => {
          if (request.mode === "navigate") return caches.match("./index.html");
          throw new Error("Bu içerik çevrimdışı önbellekte bulunamadı.");
        });
    }),
  );
});
