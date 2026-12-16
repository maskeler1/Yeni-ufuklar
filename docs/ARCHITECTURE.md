# Mimari

Yeni Ufuklar derlemesiz, paketsiz bir tarayıcı oyunudur: `index.html` klasik
`<script>` dosyalarını sırayla yükler; her modül `globalThis.YeniUfuklarData`
altında veri/fonksiyon paylaşır.

## Katmanlar ve yükleme sırası

1. **Veri** (`src/data/`) — ülkeler, projeler, araştırmalar, bölgeler, olaylar,
   başarım tanımları. Saf sabit veri; metinler `{tr, en}` çift dilli
   nesnelerdir (`i18n.pick` aktif dili seçer).
2. **Çekirdek** (`src/core/`) — `game-config` (modlar, gün/zafer sabitleri,
   dönüm noktaları, zorluk ölçekleri), `rival-ai`, `history` (120 günlük
   halka), `achievements` (değerlendirici), `shortcuts`, `advisor`, `sfx`,
   `war`, `save-validation` (şema + sanitize + `STATE_KEYS`), 
   `save-integrity` (checksum), `i18n` (TR/EN kabuk + `pick` ile çift dilli
   içerik); **20 faz paketi modülleri:** `chronicle` (kronik + v3 migrate),
   `alerts` (bildirim eşikleri/susturma), `espionage` (casusluk),
   `factions` (hizipler + risk), `routes` (ticaret rotaları), `crises`
   (büyük kriz katmanı), `theme` (açık/koyu + ülke paletleri), `tutorial`
   (öğretici), `challenge` (günlük/haftalık skor), `records` (rekorlar),
   `scenarios` (başlangıç senaryoları), `telemetry` (yerel hata günlüğü,
   varsayılan kapalı).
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

`MODES` = `{ endless (varsayılan), challenge, sandbox, story, survival }` —
alanlar: `endsByScore`, `endsByDay`, `allowsDefeat`.

- **challenge:** zafer =60 gün /220 puan; yenilgi yok.
- **endless:** zafer yok; yenilgi koşulları aktif (collapse / bankruptcy /
  uprising) → rekorlar ekranı.
- **sandbox:** ne zafer ne yenilgi.
- **story (FAZ20):** `endsByDay` + `STORY_DAY_LIMIT` =30;30. günde
  `storyCompleted` ile "Hikâye tamamlandı" sonucu; yenilgi koşulları aktif.
- **survival (FAZ20):** sonsuz + yenilgi;15. günden sonra her3 günde
  istikrar −2 (`SURVIVAL_PRESSURE_*` sabitleri).

Mod seçimi menüde yapılır, `localStorage["yeni-ufuklar-mode"]` ve kayıt
`state.mode` alanında saklanır; eski/modsuz kayıtlar `challenge` yorumlanır.
`dayLimitFor(mode)` challenge→60, story→30, diğerleri→`ENDLESS_DAY_CAP`.

## Kayıt hattı

- `persistGame` → `sanitizeState` (izin listesi `STATE_KEYS` — kronik,
  hizipler, casusluk, rotalar, kriz, tutorial, challenge, senaryo, hikâye /
  hayatta kalma alanları dâhil) + `sanitizeEventList` →
  `saveIntegrity.signPayload` (**version 3** + checksum + `chronicle`) →
  `writeSave(slot)` ve `auto` aynası. Electron'da
  `electron/save-bridge.cjs` dosyaya yazar.
- `loadGame` → `parseSave` (boyut → JSON → checksum → `validateSave` →
  `chronicle.migrate`: **v1/v2 → v3**, olaylardan kronik tohumu) →
  geçersizse otomatik yuvaya düş → `applyLoadedGame` (üst düzey
  `saved.chronicle`'ı state'e taşır; tüm yeni modüller `normalizeState`;
  challenge/senaryo sanitizasyonu; mode normalize).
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
  `faz1…final` sıralı kapılar, `ozellikler` "Madde N/20", `a11y` axe-core,
  `gorsel` görsel regresyon (yerel; CI dışı), `electron-smoke` GUI dumanı
  (başlatılamazsa atlar; CI'da koşar).
- Kapı sırası: `lint → test → ilgili faz e2e → final`; sürüm öncesi
  `format:check`.
