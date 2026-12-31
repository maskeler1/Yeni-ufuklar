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
  // 0.0.0-a21 — Ö41: oyuncu temayı kendisi seçmediyse sistem temasına
  // (prefers-color-scheme) uyulur; seçtiği tema sonra hep korunur.
  let themeChosen = false;

  const LIGHT_QUERY = "(prefers-color-scheme: light)";

  function systemTheme() {
    try {
      return globalThis.matchMedia?.(LIGHT_QUERY)?.matches ? "light" : "dark";
    } catch {
      return DEFAULT_PREFS.theme;
    }
  }

  // Kayıtta geçerli bir tema var mı (oyuncunun kendi seçimi)?
  function hasStoredTheme(raw) {
    if (typeof raw !== "string" || !raw) return false;
    try {
      const parsed = JSON.parse(raw);
      return Boolean(parsed) && THEMES.includes(parsed.theme);
    } catch {
      return false;
    }
  }

  function load() {
    let raw;
    try {
      raw = globalThis.localStorage?.getItem(STORAGE_KEY);
    } catch {
      raw = null;
    }
    prefs = sanitizePrefs(raw);
    themeChosen = hasStoredTheme(raw);
    if (!themeChosen) prefs = { ...prefs, theme: systemTheme() };
    return prefs;
  }

  function save() {
    try {
      // Tema yalnız oyuncu seçtiyse yazılır; yoksa sistem temasına uyulur.
      const stored = themeChosen ? prefs : { palette: prefs.palette };
      globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(stored));
    } catch {
      /* depolama kapalıysa sessizce geç */
    }
  }

  function followsSystem() {
    return !themeChosen;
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
    themeChosen = true;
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

  // Sistem teması değişirse (ör. telefon gece kipine geçerse) ve oyuncu
  // kendi seçimini yapmadıysa tema da değişir.
  function onSystemChange() {
    if (themeChosen) return prefs;
    prefs = { ...prefs, theme: systemTheme() };
    return apply();
  }

  let listening = false;
  function init() {
    load();
    if (!listening) {
      try {
        const query = globalThis.matchMedia?.(LIGHT_QUERY);
        query?.addEventListener?.("change", onSystemChange);
        listening = Boolean(query?.addEventListener);
      } catch {
        listening = false;
      }
    }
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
    systemTheme,
    followsSystem,
    onSystemChange,
  };

  // Defer script → documentElement hazır; açılışta uygula.
  init();
})(globalThis);
