# Bütünsel Denetim Raporu — Yeni Ufuklar (2. Tur)

**Tarih:** 2026-12-12 · **Dal:** `feature/20-ozellik` @ `1cfd6ce` ·
**main:** `51cf9ff` (origin ile eşit) · **Kapsam:** spec'in9 denetim alanı ·
**Yöntem:** spesifikasyona karşı taze tam test turu, kod taraması, GitHub CI
durumu.

**Güncelleme (aynı gün):** "tamamıyla uygula" onayı alındı → P2-1…4
**uygulandı** (commit `b1e1eca`; gate'ler yeşil). Aşağıdaki maddeler
uygulama durumuyla işaretlidir; P3 maddeleri not olarak kaldı.

---

## 1. Durum:20 faz + FİNAL tamamlandı (yeniden doğrulandı)

| Aşama | Durum |
| --- | --- |
| Faz F1–F20 | ✅ hepsi commit'li (`1b0fcd8`…`31515df`), faz kapıları faz sırasında yeşil |
| FİNAL KONTROL | ✅ lint · unit **143/143** · faz1 **30** · faz2 **21** · faz3 **20** · faz4 **19** · final **21** · ozellikler **55** (Madde N/20) · a11y **6** · `format:check` ✅ · gorsel **13** (yerel) |
| electron-smoke | ⚪ yerelde GUI olmadığı için atlandı; **GitHub CI'da `completed success`** |
| CI (e2e.yml sırası) | ✅ `feature/20-ozellik`: e2e + build(linux) + build(windows) yeşil · `main`: e2e yeşil |
| Repo yönetimi | ✅ `feature/20-ozellik` push'lu (CI tetikleyen ad) · Dependabot **#2/#3/#4** birleşti · açık PR **0** |

### Denetim alanı bulguları (yeşil)

- **Güvenlik:** tüm yeni alanlar `STATE_KEYS`'te (kronik/hizipler/casusluk/
  rotalar/kriz/tutorial/challenge/senaryo/hikâye/hayatta kalma) ✅ · kayıt
  imzası `sign/verifyPayload` ✅ · v3 kronik şekil denetimi ✅ · dış ağ çağrısı
  yok (telemetri yalnız `localStorage`) ✅ · auto yuva her kayıtta yedekli ✅.
- **UI/UX:**5 mod + senaryo + öğretici + tema + profil + kronik/bildirim/
  casusluk panelleri e2e ile korunuyor · a11y **6/6** · mobil6 sekme · TR/EN
  içerik + sonuç ekranı/durum çubuğu i18n (2. tur P1-1).
- **Oynanış:** yenilgi koşulları challenge dışı modlarda korunuyor; hikâye
 30. gün sonu ve hayatta kalma baskısı testli; challenge zaferi değişmedi.
- **Kartlar/İçerik:**25 başarım (gizli maske),16 olay + kriz katmanı,
 10 araştırma konusu + dal seçimi, hizip/diplomasi kartları — hepsi veri
  testlerinde.
- **Performans:** dashboard trend önbelleği +2 sn kısıtı, tarihçe sparkline
  throttle, `YeniUfuklarData.perf` sayacı.
- **Kaydetme:** v3 migration (madde16: v1→tüm sistemler + v3), bozuk kayıt
  otomatik yuvaya düşme, Electron köprüsü birim testi.
- **Kod:**12 yeni `src/core` modülü ayrık (chronicle/alerts/espionage/
  factions/routes/crises/theme/tutorial/challenge/records/scenarios/
  telemetry),143 birim +9 e2e dosyası.
- **Diğer:** PWA güncelleme bildirimi ✅ · CI artifact (build-linux/windows/
  release `upload-artifact`) ✅ · Dependabot güncel ✅.

---

## 2. Kalan eksikler — öncelik sırası ve somut düzeltmeler

### P2 — Görünürlük / tutarlılık ✅ uygulandı (madde1–4, `b1e1eca`)

1. **✅ `docs/ARCHITECTURE.md` bayat.**
   - "Mod sistemi" bölümü hâlâ `MODES = { endless, challenge, sandbox }`
     diyor — **5 mod** var (story/survival + `dayLimitFor` farkı).
   - "Çekirdek" modül listesinde12 yeni modül yok (chronicle, alerts,
     espionage, factions, routes, crises, theme, tutorial, challenge,
     records, scenarios, telemetry).
   - i18n tanımı "TR/EN kabuk" — artık içerik de çift dilli; kayıt hattı
     v3 migration'ı yansıtmıyor.
   - **Fix:**4 bölümü güncellemek (~30 satır); kapı: `format:check` + docs
     testi yok, review yeterli.

2. **✅ `CONTRIBUTING.md` güncellenmemiş.**
   - "Kapı sırası" e2e listesinde `gorsel.js` yok, "Madde N/16" referansı
     kalmış olabilir; yeni modül eklerken `STATE_KEYS` + test32 script
     sırası kuralı yazılmalı.
   - **Fix:** kapı sırasına `gorsel.js` (yerel) notu + "yeni core modülü
     eklerken"3 maddelik checklist.

3. **✅ SFX tutarsızlığı (yeni olaylar).**
   - Doğal krizler `playSfx("error")` çalıyor; **hizip krizleri**
     (grev/ayaklanma/darbe, `actions.js:322` döngüsü) ve **casusluk
     sonuçları** (`resolveDue` döngüsü) ses çalmıyor — yalnız toast.
   - **Fix:** hizip kriz döngüsüne `playSfx("error")`; casuslukta
     success→`success`, fail/caught→`error`; kapı: lint + unit + faz2 +
     ozellikler + elle tetikleme.

4. **✅ 2 kalan statik Türkçe metin.**
   - `actions.js:910` "Kayıt hatası" (saveIndicator), `render.js:80`
     "Ülkeni seç" (startButton) i18n'den geçmiyor.
   - **Fix:** `save.errorLabel` + `setup.pickCountry` anahtarları (TR/EN),
     `i18n.t` ile; kapı: lint + unit + final.

### P3 — Düşük öncelik (not)

5. **electron-smoke yerelde atlanıyor** (GUI yok) — CI'da yeşil. Tam yerel
   doğrulama istenirse: `xvfb-run npm run test:electron`.
6. **`gorsel.js` CI'da koşmuyor** — OS/font bağımlılığı nedeniyle bilinçli
   karar; istenirse e2e.yml'e eklenebilir (önerim: eklenmesin).
7. **Yerel Node v20.20.2** — README ön koşulu22+; CI zaten22 kullanıyor,
   testler20'de de geçiyor. Yerel ortam notu.
8. **Denge ince ayarı (tasarım, kod değil):** hayatta kalma baskısı
   (15+ her3 gün −2), kriz eşiği, casusluk maliyeti/cezası ilk oyun
   oturumlarından sonra gözden geçirilebilir. **Fix önerisi:** oynanış
   sonrası karar; şimdilik test edilmiş değerler korunur.
9. **Kozmetik:** FAZ20 commit mesajında "istihar" yazım hatası (geçmişte).

---

## 3. Önerilen uygulama sırası (onay bekliyor)

| Sıra | İş | Kapsam | Gate |
| --- | --- | --- | --- |
| 1 | Madde3 — hizip/casusluk SFX | actions.js2 döngü | lint + unit + faz2 + ozellikler |
| 2 | Madde4 —2 statik metin i18n | i18n + actions + render | lint + unit + final |
| 3 | Madde1 — ARCHITECTURE güncelle | docs/ARCHITECTURE.md | format:check |
| 4 | Madde2 — CONTRIBUTING güncelle | CONTRIBUTING.md | format:check |

**Sonuç:**4 madde uygulandı ve gate'lerden geçti (`b1e1eca`). Push için
ayrı onay + kimlik gerekir; P3 maddeleri (xvfb, gorsel-CI, Node20 notu,
denge ayarı) bilinçli olarak bekletildi.


---

## 3. TUR — Arayüz yenilemesi + altın palet sonrası (aynı gün)

Yenileme (`0a38c5b` neon/cam + `e3a2305` altın palet) sonrası taze
doğrulama: **lint · unit143 · faz1-4 (30/21/20/19) · final21 ·
ozellikler55 (Madde…20/20) · a11y6 · gorsel13 · format:check** — hepsi
yeşil. Ek taramalar: SW (ağ-öncelikli + hash önbellek + güncelleme
bildirimi ✔), STATE_KEYS story/survival ✔, save-bridge v1+v2+v3 ✔,
CI set = spec set (final.js CI'da en sonda) ✔, upload-artifact7
workflow'da ✔, README'de görsel yok (eski arayüz riski yok) ✔,
statik TR metin0 ✔.

### Tespitler (öncelik sırası)

| # | Öncelik | Bulgu | Somut düzeltme |
|---|---|---|---|
| 1 | **P1 ✅ uygulandı** (`ed2b6dc`) | **Açık temada oyun ekranı6 ciddi kontrast ihlali** (axe: `color-contrast`, ilk `#save-button`) + **h1 gradyanı beyaz üzerinde soluk** (görsel kanıt: `ekran-acik-tema.png`). Nedeni: yenilemede sabit açık renkler (`#c6d1ec`, `#dce6ff`, `#cbd6ef`…) açık zeminde kayboldu; h1 gradyanı koyu için tasarlandı. a11y e2e **yalnız koyu** temayı tarıyor — açık tema kapsam dışı. | (a) `:root[data-theme="light"]` bloğuna ihlal eden kurallar için koyu metin eşdeğerleri + h1 için açık tema gradyanı (koyu mürekkep→koyu teal). (b) `a11y.js`'e tema döngüsü: tara → `#theme-button` → tekrar tara → geri al (kalıcı koruma). ~30 satır. |
| 2 | **P1 (aksiyon)** | **4 commit push bekliyor** (`0a38c5b`, `e3a2305`, `ed2b6dc`, `a040ab8`); CI yenileme üzerinde hiç koşmadı (son yeşil CI redesign öncesi). | Kullanıcı onayı + taze PAT (`repo`+`workflow`) ile push; CI (e2e+build×2+audit) izlenir. |
| 3 | P2 | `gorsel.js` CI'da koşmuyor (bilinçli "yerel" kararı dokümante). | İstenirse: baseline'ları repo'ya commit + `e2e.yml`'e adım + Linux font farkı için SSIM/pixel toleransı; ya da karar kalıcıleştirilir. |
| 4 | P3 | Mobil performans: `background-attachment: fixed` (aurora) +17 `backdrop-filter` — düşük güçlü cihazda kaydırma boyaması. | `@media (max-width:6000px)` yerine600px'de `background-attachment: scroll`; mobilde blur `6px`e düşür veya yalnız büyük panellerde tut. |
| 5 | P3 | Yerel Node **v20.20.2**, `engines`22+ (CI22 ✔; testler20'de yeşil). | Yerel Node22+ kur veya README/CONTRIBUTING'e "yerel20'de de geçer" notu. |
| 6 | P3 | CI'da `final.js` spec sırasından farklı yerde (en sonda özet kapı). Set aynı. | İstenirse `e2e.yml`'de final'i faz4'ün sonrasına taşı. |
| 7 | P3 | Oynanış dengesi (kriz/hizip/casusluk frekansları) —2. tur P3-8, onaylanmadı. |100-gün simsülasyon log'u + frekans raporu → eşik ayarı. |
| 8 | P3 | README'de yeni arayüz görseli yok (opsiyonel). | `ekran-gorseli.png`'yi `docs/`a alıp README'ye bağla. |

**Durum:** #1 uygulandı (`ed2b6dc` — açık tema kontrast + axe tema
döngüsü, a11y8/8). #2 (push) onay bekliyor. Ek olarak ek geliştirme
FAZ A (oyun hızı1×/2×) `a040ab8` ile tamamlandı; FAZ B (vergi sistemi)
sıradaki faz.
