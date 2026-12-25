"use strict";

(function (global) {
  const data = global.YeniUfuklarData || (global.YeniUfuklarData = {});

  const SHORTCUTS = {
    " ": "toggle-pause",
    Spacebar: "toggle-pause",
    // 0.43.0 — yalnız iki hız: 1 tuşu 1×, 2 tuşu 2×; + ve − hızı
    // değiştirir; ? yardımı açar.
    1: "speed-1",
    2: "speed-2",
    "+": "speed-up",
    "=": "speed-up",
    "-": "speed-down",
    "?": "help",
    s: "save",
    S: "save",
    l: "load",
    L: "load",
  };

  function resolveShortcut(event) {
    if (!event || typeof event.key !== "string") return null;
    if (event.ctrlKey || event.metaKey || event.altKey) return null;
    return Object.prototype.hasOwnProperty.call(SHORTCUTS, event.key)
      ? SHORTCUTS[event.key]
      : null;
  }

  const SPEED_STEPS = ["1", "2"];

  data.shortcuts = { SHORTCUTS, SPEED_STEPS, resolveShortcut };
})(globalThis);
