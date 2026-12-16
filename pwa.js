"use strict";

if ("serviceWorker" in navigator && window.isSecureContext) {
  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register("./service-worker.js")
      .then((registration) => {
        // FAZ19 — "Yeni sürüm hazır" bildirimi: yeni SW indirilip
        // devralmaya hazırsa (skipWaiting + claim) kullanıcıya haber ver.
        const notifyUpdate = () => {
          if (window.__yeniUfuklarUpdateNotified) return;
          window.__yeniUfuklarUpdateNotified = true;
          window.dispatchEvent(new CustomEvent("yeni-ufuklar:update-ready"));
        };
        if (registration.waiting && navigator.serviceWorker.controller)
          notifyUpdate();
        registration.addEventListener("updatefound", () => {
          const worker = registration.installing;
          if (!worker) return;
          worker.addEventListener("statechange", () => {
            if (
              worker.state === "installed" &&
              navigator.serviceWorker.controller
            )
              notifyUpdate();
          });
        });
      })
      .catch((error) => {
        console.warn("Çevrimdışı kullanım etkinleştirilemedi.", error);
      });
  });
}
