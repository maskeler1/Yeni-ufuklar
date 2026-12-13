# Mimari

Yeni Ufuklar derlemesiz, paketsiz bir tarayıcı oyunudur: `index.html` klasik
`<script>` dosyalarını sırayla yükler; her modül `globalThis.YeniUfuklarData`
altında veri/fonksiyon paylaşır.

## Katmanlar ve yükleme sırası

1. **Veri** (`src/data/`) — ülkeler, projeler, araştırmalar, bölgeler, olaylar,
   başarım tanımları. Saf sabit veri.
2. **Çekirdek** (`src/core/`) — `game-config` (modlar, gün/zafer sabitleri,
   dönüm noktaları, zorluk ölçekleri), `rival-ai`, `history` (120 günlük
   halka), `achievements` (değerlendirici), `shortcuts`, `advisor`, `sfx`,
   `war`, `save-validation` (şema + sanitize), `save-integrity` (checksum),
   `i18n` (TR/EN kabuk).
3. **Uygulama** (`src/app/`) — üç dosya:
   - `core.js` — eleman seçicileri, üst düzey `let` durum (state, events,
     ticker …) ve paylaşım yardımcıları (`stabilityFloor`, `clampStability`).
   - `render.js` — tüm DOM çizimi (`render`, `renderHistory`, panel
     render'ları) + `perfStats` ölçümü.
   - `actions.js` — oyun döngüsü (`advanceDay`, rakipler, olaylar), kayıt
     (`persistGame`/`loadGame`/`parseSave`), mod/yenilgi mantığı, kısayol
     işleyicisi.
4. **Kabuk** — `index.html`, `styles.css`, `pwa.js`, `service-worker.js`;
   masaüstü için `main.cjs` + `preload.cjs` + `electron/save-bridge.cjs`.

Bölge sınırları: `core.js` dosya başı → `renderCountryPicker(`; `render.js`
iki bölge (`renderCountryPicker`→`startGame`, `selectRegion`→`desktopSaveAvailable`);
`actions.js` (`startGame`→`selectRegion`, `desktopSaveAvailable`→EOF).

## Mod sistemi

`MODES` = `{ endless (varsayılan), challenge, sandbox }` — alanlar:
`endsByScore`, `endsByDay`, `allowsDefeat`. Zafer yalnız challenge'da
(60 gün / 220 puan); yenilgi yalnız endless'de (collapse / bankruptcy /
uprising); sandbox ne zafer ne yenilgi görür. Mod seçimi menüde yapılır,
`localStorage["yeni-ufuklar-mode"]` ve kayıt `state.mode` alanında saklanır;
eski kayıtlar `challenge` yorumlanır.

## Kayıt hattı

- `persistGame` → `sanitizeState` + `sanitizeEventList` →
  `saveIntegrity.signPayload` (version 2 + checksum) → `writeSave(slot)` ve
  `auto` aynası. Electron'da `electron/save-bridge.cjs` dosyaya yazar.
- `loadGame` → `parseSave` (boyut → JSON → checksum → `validateSave`) →
  geçersizse otomatik yuvaya düş → `applyLoadedGame` (mode normalize +
  yeniden imzalama).
- Dürüst sınır: checksum anahtarı istemcidedir; ayrıntı README
  "Kayıt bütünlüğü".

## Çizim ve performans

`render()` her eylem ve her ticker turunda çağrılır. `renderHistory`
içerik imzasıyla (uzunluk + son gün/para/puan) değişmedikçe atlar; 4× hız +
200+ gün rejiminde çizim 2 sn'de bire kısıtlanır. Ölçüm: `YeniUfuklarData.perf`.

## Testler

- `tests/unit/*.test.js` — `node --test`; veri/şema/i18n/kısayol/kayıt
  kontratları, kaynak regex'leri (`tests/helpers/source.js`).
- `tests/e2e/*.js` — Playwright, sunucu8080; `harness.js` ortak açılış.
  `faz1…final` sıralı kapılar, `ozellikler` "Madde N/16", `a11y` axe-core,
  `electron-smoke` GUI dumanı (başlatılamazsa atlar).
- Kapı sırası: `lint → test → ilgili faz e2e → final`; sürüm öncesi
  `format:check`.
