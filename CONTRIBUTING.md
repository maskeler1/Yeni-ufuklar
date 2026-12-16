# Katkı rehberi

## Ortam

- Node.js **22+** (`package.json` `engines`).
- Sunucu: `python3 -m http.server 8080` (e2e testleri için açık olmalı).
- Masaüstü çalıştırma: `npm start` (Electron).

## Günlük komutlar

```sh
npm run lint          # ESLint
npm run format        # Prettier biçimletir
npm run format:check  # biçim denetimi (sürüm öncesi kapı)
npm test              # birim testleri (node --test)
node tests/e2e/faz1.js … final.js   # e2e kapıları (sırayla)
node tests/e2e/gorsel.js            # görsel regresyon (yerel; CI'da yok)
npm run test:electron # Electron dumanı (başlatılamazsa atlar)
```

## Kapı sırası

Her değişiklik paketinde **önce doğrulama, sonra ilerleme**:

1. `npm run lint`
2. `npm test`
3. İlgili faz/ların e2e dosyaları (sırayla; biri kırmızıysa düzelt–tekrar)
4. Sürüm öncesi: `npm run format:check` + `faz1…final` + `ozellikler`
   ("Madde N/20" —20 faz paketi imza kontrolleri) + `a11y` + yerelde
   `gorsel.js`
5. CI (`.github/workflows/e2e.yml`) aynı sırayı `main` ve `feature/**`
   push'larında koşar; electron-smoke CI'da GUI ile çalışır.

## Kod düzeni

- Prettier kapsamı: `src/**/*.{js,css}`, `tests/**/*.js`, `*.js`.
  `index.html`/`README.md` elle biçimlenir.
- Klasik script yapısı: üst düzey `const/let/function` paylaşımlıdır;
  yeni global'ler `src/app` dosyalarında tanımlanıyorsa ESLint
  `collectAppGlobals` tarafından otomatik toplanır.
- Kaynak-bağımlı testler (`tests/helpers/source.js`) regex'i geniş
  (`\s*`, `,?`) tutun; Prettier yeniden dizilimi kırmasın.
- Türkçe kullanıcı metinleri oyun içeriğindedir; kabuk metinleri i18n
  sözlüğünde TR+EN'dir. Yeni HTML `data-i18n` anahtarının **iki** dilde de
  karşılığı olmalı. İçerik metinleri (olay/başarım/danışman/araştırma)
  `{tr, en}` nesnesidir; görüntüleme `i18n.pick(...)` ile yapılır.
- **Yeni `src/core` modülü eklerken (kontrol listesi):**
  1. `save-validation.js` → `STATE_KEYS`'e state alanlarını ekle
     (yoksa kayıtta silinir);
  2. `index.html` + `service-worker.js` (APP_ASSETS) + `tests/unit/
     data-schema.test.js` `dataFiles` listelerine script'i **aynı sırayla**
     ekle (test32 script sırası HTML ile birebir ister);
  3. Yeni UI metinleri i18n'de TR+EN; `normalizeState` varsa
     `applyLoadedGame` zincirine ekle;
  4. İlgili faz e2e + `ozellikler` "Madde N/20" kontrolü yaz.

## Kayıt/format değişiklikleri

- Şema: `src/core/save-validation.js` (`STATE_KEYS` + `validateSave`).
- İmza: `src/core/save-integrity.js`. Eski kayıtlar geriye dönük okunur;
  yeni kayıtlar **`version: 3`** imzalıdır (kronik alanı dâhil);
  `chronicle.migrate` v1/v2 → v3 taşır — eski formatı **kırma**.
- Electron yazma yolu: `electron/save-bridge.cjs` (v1+v2+v3 kabul).

## Commit / push

- Açıklayıcı, conventional biçimli mesajlar (`feat:`, `fix:`, `docs:` …).
- İşler `feature/**` dallarında yürütülür (CI bu dallarda tetiklenir);
  `main` dalına push ve büyük sürüm kararları incelemeden geçer.
- Push için kullanıcı onayı + geçerli kimlik gerekir; token ortama yazılmaz.
