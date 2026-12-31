"use strict";

// 0.0.0-a22 — Ö40: Android geri tuşu (ve tarayıcının geri düğmesi) açık
// pencereyi ya da Menü'yü kapatır. Bir katman (modal <dialog> ya da Menü)
// açılınca geçmişe tek bir kayıt eklenir; geri tuşu bu kaydı geri alır
// (`popstate`) ve en üstteki katman Esc ile aynı yoldan kapanır (`cancel`
// olayı; engellenirse pencere açık kalır). Katman başka yoldan kapanınca
// eklenen kayıt sessizce geri alınır, böylece bir sonraki geri tuşu boşa
// gitmez. Oyun kodu Tauri için ayrıca değiştirilmez (kural 6): bu yalnız
// web görünümünün kendi geçmişini kullanır; Tauri Android geri tuşunu
// web görünümünün geçmişine gönderir.
(function (global) {
  const data = global.YeniUfuklarData || (global.YeniUfuklarData = {});

  const STATE_KEY = "novaLayer";

  // Saf karar: geri tuşuna basıldığında ne yapılacağı.
  // layers: açık katmanlar (alttan üste), her biri { kind, dismiss() }.
  // dismiss() true dönerse katman kapandı, false dönerse açık kaldı.
  function handleBack(layers) {
    const count = layers.length;
    const top = count ? layers[count - 1] : null;
    if (!top) return { closed: null, rearm: false };
    const closed = top.dismiss() !== false;
    // Kapanmayan (zorunlu) pencerede ya da altında başka katman varken
    // kayıt yeniden eklenir; ikinci geri tuşu uygulamadan çıkarmasın.
    const rest = closed ? count - 1 : count;
    return { closed: closed ? top.kind : null, rearm: rest > 0 };
  }

  // win: { history, addEventListener }, getLayers(): katman listesi.
  function create({ win, getLayers }) {
    let armed = false;
    let skipNext = false;

    function arm() {
      if (armed || !win?.history?.pushState) return;
      try {
        win.history.pushState({ [STATE_KEY]: true }, "");
        armed = true;
      } catch {
        armed = false;
      }
    }

    function disarm() {
      if (!armed) return;
      armed = false;
      const current = win.history?.state;
      // Yalnız bizim eklediğimiz kayıt en üstteyse geri alınır.
      if (current && current[STATE_KEY]) {
        skipNext = true;
        try {
          win.history.back();
        } catch {
          skipNext = false;
        }
      }
    }

    // Katmanlar değişince çağrılır (pencere açıldı/kapandı, Menü).
    function sync() {
      if (getLayers().length) arm();
      else disarm();
    }

    function onPopState() {
      if (skipNext) {
        skipNext = false;
        return;
      }
      armed = false;
      const result = handleBack(getLayers());
      if (result.rearm) arm();
      return result;
    }

    win?.addEventListener?.("popstate", onPopState);
    return {
      sync,
      onPopState,
      isArmed: () => armed,
    };
  }

  data.backButton = { STATE_KEY, handleBack, create };
})(globalThis);
