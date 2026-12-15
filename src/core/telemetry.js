"use strict";

// FAZ17 — Yerel hata telemetresi: VARSAYILAN KAPALI. Hatalar yalnızca
// tarayıcıda saklanır, hiçbir ağa gönderilmez; kullanıcı günlüğü açıp
// oyun kaydıyla birlikte dışa aktarabilir.
(function (global) {
  const data = global.YeniUfuklarData || (global.YeniUfuklarData = {});
  const STORAGE_KEY = "yeni-ufuklar-telemetry";
  const MAX_ENTRIES = 100;
  let enabled = false;
  let entries = [];

  function loadLocal() {
    try {
      const raw = global.localStorage?.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed.entries))
        entries = parsed.entries.slice(-MAX_ENTRIES);
      if (parsed.enabled === true) enabled = true;
    } catch {
      // Bozuk telemetri kaydı yok sayılır.
    }
  }

  function persistLocal() {
    try {
      global.localStorage?.setItem(
        STORAGE_KEY,
        JSON.stringify({ enabled, entries: entries.slice(-MAX_ENTRIES) }),
      );
    } catch {
      // Kota/dolu depolama: loglama sessizce düşer.
    }
  }

  function setEnabled(value) {
    enabled = value === true;
    persistLocal();
    return enabled;
  }

  function isEnabled() {
    return enabled;
  }

  function record(source, message) {
    if (!enabled) return false;
    entries.push({
      at: new Date().toISOString(),
      source: String(source ?? "hata").slice(0, 50),
      message: String(message ?? "").slice(0, 300),
    });
    if (entries.length > MAX_ENTRIES) entries = entries.slice(-MAX_ENTRIES);
    persistLocal();
    return true;
  }

  function log() {
    return entries.slice();
  }

  function clear() {
    entries = [];
    persistLocal();
  }

  function exportLog() {
    return { enabled, entries: log() };
  }

  function init() {
    loadLocal();
    if (typeof global.addEventListener !== "function") return;
    global.addEventListener("error", (event) => {
      record("error", event?.message || "Yakalanmamış hata");
    });
    global.addEventListener("unhandledrejection", (event) => {
      const reason = event?.reason;
      record(
        "rejection",
        reason?.message || String(reason) || "Beklenmeyen reddetme",
      );
    });
  }

  data.telemetry = {
    STORAGE_KEY,
    record,
    log,
    clear,
    exportLog,
    setEnabled,
    isEnabled,
    init,
  };

  if (global.document) init();
})(globalThis);
