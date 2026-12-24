"use strict";

(function (global) {
  const data = global.YeniUfuklarData || (global.YeniUfuklarData = {});

  const SHORTCUTS = {
    " ": "toggle-pause",
    Spacebar: "toggle-pause",
    // 0.33.0 — 1…8 tuşları sekiz hız kademesini seçer (1×, 2×, 3×, 4×,
    // 8×, 16×, 32×, 64×); + ve − bir kademe değiştirir; ? yardımı açar.
    1: "speed-1",
    2: "speed-2",
    3: "speed-3",
    4: "speed-4",
    5: "speed-8",
    6: "speed-16",
    7: "speed-32",
    8: "speed-64",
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

  const SPEED_STEPS = ["1", "2", "3", "4", "8", "16", "32", "64"];

  data.shortcuts = { SHORTCUTS, SPEED_STEPS, resolveShortcut };
})(globalThis);
