"use strict";

(function (global) {
  const data = global.YeniUfuklarData || (global.YeniUfuklarData = {});

  const SHORTCUTS = {
    " ": "toggle-pause",
    Spacebar: "toggle-pause",
    1: "speed-1",
    2: "speed-2",
    // Yalnız1× ve2× kademesi var; "3" artık hız seçmez (oyun hızı1/2).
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
