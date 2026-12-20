# Mimari

NOVA derlemesiz, paketsiz bir tarayıcı oyunudur: `index.html` klasik
`<script>` dosyalarını sırayla yükler; her modül `globalThis.YeniUfuklarData`
altında veri/fonksiyon paylaşır.

## Katmanlar ve yükleme sırası

1. **Veri** (`src/data/`) — ülkeler, projeler, araştırmalar, bölgeler, olaylar,
   başarım tanımları. Saf sabit veri; metinler `{tr, en}` çift dilli
   nesnelerdir (`i18n.pick` aktif dili seçer).
2. **Çekirdek** (`src/core/`) — `game-config` (modlar, gün sabitleri, başlangıç hazinesi,
   dönüm noktaları, zorluk ölçekleri), `rival-ai`, `history` (120 günlük
   halka), `achievements` (değerlendirici), `shortcuts`, `advisor`, `sfx`,
   `war`, `save-validation` (şema + sanitize + `STATE_KEYS`),
   `save-integrity` (checksum), `i18n` (TR/EN kabuk + `pick` ile çift dilli
   içerik); **20 faz paketi modülleri:** `chronicle` (kronik + v3 migrate),
   `alerts` (bildirim eşikleri/susturma), `espionage` (casusluk),
   `factions` (hizipler + risk), `routes` (ticaret rotaları), `crises`
   (büyük kriz katmanı), `theme` (açık/koyu + ülke paletleri), `tutorial`
   (öğretici), `records` (rekorlar), `scenarios` (başlangıç senaryoları),
   `telemetry` (yerel hata günlüğü, varsayılan kapalı); **0.6.0:**
   `currency` (ülke parası; piyasa kuruyla gösterim, 1 birim = 1.000 $,
   kur ve fiyat düzeyi kayması), `laws` (yasa kartları + ülke kimliği),
   `return-decisions` (oyuna dönüşte en çok 3 bekleyen karar).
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

`MODES` = `{ endless (varsayılan), sandbox, survival }` — tek alan:
`allowsDefeat`. Zafer koşulu, sıralama ve gün sınırı yoktur (0.6.0).

- **endless:** yenilgi koşulları aktif (collapse / bankruptcy / uprising) →
  rekorlar ekranı.
- **sandbox:** yenilgi yok.
- **survival (FAZ20):** sonsuz + yenilgi;15. günden sonra her3 günde
  istikrar −2 (`SURVIVAL_PRESSURE_*` sabitleri).

Mod seçimi menüde yapılır, `localStorage["yeni-ufuklar-mode"]` ve kayıt
`state.mode` alanında saklanır. Eski kayıtlardaki `challenge` / `story`
(`LEGACY_MODES`) ve modsuz kayıtlar yüklenince `endless` olur.
`dayLimitFor(mode)` her mod için `ENDLESS_DAY_CAP` döner.

## Kayıt hattı

- `persistGame` → `sanitizeState` (izin listesi `STATE_KEYS` — kronik,
  hizipler, casusluk, rotalar, kriz, tutorial, senaryo, hayatta kalma,
  para, yasa ve bekleyen karar alanları dâhil) + `sanitizeEventList` →
  `saveIntegrity.signPayload` (**version 3** + checksum + `chronicle`) →
  `writeSave(slot)` ve `auto` aynası. Electron'da
  `electron/save-bridge.cjs` dosyaya yazar.
- `loadGame` → `parseSave` (boyut → JSON → checksum → `validateSave` →
  `chronicle.migrate`: **v1/v2 → v3**, olaylardan kronik tohumu) →
  geçersizse otomatik yuvaya düş → `applyLoadedGame` (üst düzey
  `saved.chronicle`'ı state'e taşır; tüm yeni modüller `normalizeState`;
  senaryo sanitizasyonu; eski challenge/story → endless).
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
