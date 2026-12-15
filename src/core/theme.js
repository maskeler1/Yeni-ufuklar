"use strict";

// FAZ9 — Tema: açık/koyu mod + ülke paletleri; tercih tarayıcıda saklanır
// (localStorage). Oyun kaydından bağımsızdır.
(function (global) {
  const data = global.YeniUfuklarData || (global.YeniUfuklarData = {});

  const STORAGE_KEY = "yeni-ufuklar-theme";
  const THEMES = ["dark", "light"];
  const PALETTES = [
    "turkiye",
    "abd",
    "almanya",
    "japonya",
    "hindistan",
    "brezilya",
  ];
  const DEFAULT_PREFS = { theme: "dark", palette: "turkiye" };

  function sanitizePrefs(raw) {
    let parsed = null;
    if (typeof raw === "string" && raw) {
      try {
        parsed = JSON.parse(raw);
      } catch {
        parsed = null;
      }
    }
    const prefs = parsed && typeof parsed === "object" ? parsed : {};
    return {
      theme: THEMES.includes(prefs.theme) ? prefs.theme : DEFAULT_PREFS.theme,
      palette: PALETTES.includes(prefs.palette)
        ? prefs.palette
        : DEFAULT_PREFS.palette,
    };
  }

  let prefs = { ...DEFAULT_PREFS };

  function load() {
    try {
      prefs = sanitizePrefs(globalThis.localStorage?.getItem(STORAGE_KEY));
    } catch {
      prefs = { ...DEFAULT_PREFS };
    }
    return prefs;
  }

  function save() {
    try {
      globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(prefs));
    } catch {
      /* depolama kapalıysa sessizce geç */
    }
  }

  function apply() {
    const root = globalThis.document?.documentElement;
    if (!root) return prefs;
    root.dataset.theme = prefs.theme;
    root.dataset.palette = prefs.palette;
    return prefs;
  }

  function setTheme(theme) {
    if (!THEMES.includes(theme)) return prefs;
    prefs = { ...prefs, theme };
    save();
    return apply();
  }

  function toggleTheme() {
    return setTheme(prefs.theme === "dark" ? "light" : "dark");
  }

  function setPalette(palette) {
    if (!PALETTES.includes(palette) || prefs.palette === palette) {
      // Palet aynıysa yine de uygula (ilk açılışta dataset henüz boş olabilir)
      if (!PALETTES.includes(palette)) return prefs;
      prefs = { ...prefs, palette };
      save();
      return apply();
    }
    prefs = { ...prefs, palette };
    save();
    return apply();
  }

  function getPrefs() {
    return { ...prefs };
  }

  function init() {
    load();
    return apply();
  }

  data.theme = {
    STORAGE_KEY,
    THEMES,
    PALETTES,
    sanitizePrefs,
    load,
    save,
    apply,
    setTheme,
    toggleTheme,
    setPalette,
    getPrefs,
    init,
  };

  // Defer script → documentElement hazır; açılışta uygula.
  init();
})(globalThis);
