"use strict";

(function (global) {
  const data = global.YeniUfuklarData || (global.YeniUfuklarData = {});

  const SHORTCUTS = {
    " ": "toggle-pause",
    Spacebar: "toggle-pause",
    1: "speed-1",
    2: "speed-2",
    3: "speed-4", // 3. kademe4× (seçenekler1/2/4 — "3" select.value'ı "" yapıyordu)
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

  data.shortcuts = { SHORTCUTS, resolveShortcut };
})(globalThis);
