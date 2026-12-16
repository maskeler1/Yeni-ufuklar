# Bütünsel Denetim Raporu — Yeni Ufuklar (main @ `dfa5d3e`)

**Tarih:** 2026-12-12 · **Kapsam:** 11 alan · **Yöntem:** kod okuması, birim/e2e suite
(116 birim + 145 e2e kontrolü, `format:check`/`lint` yeşil), canlı tarayıcı
probları (gün/olay/kayıt/performans/i18n/axe) ve Electron köprüsü incelemesi.
**Bu rapor uygulama değildir**; düzeltmeler onay sonrası sırayla alınır.

Öncelik: **P1** = oynanış/veri bozar · **P2** = önemli iyileştirme · **P3** = kozmetik/gelecek.

## Özet

| # | Alan | P1 | P2 | P3 | Durum |
|---|------|----|----|----|-------|
| 1 | Güvenlik | 0 | 1 | 2 | Sağlam (CSP, sandbox, checksum dürüst sınırı belgeli) |
| 2 | UI/UX | 0 | 1 | 2 | Sağlam; hız kısayolu hatası oynanıştan düşüyor (P1-1) |
| 3 | Oynanış | 1 | 1 | 1 | **P1-1 burada**; sonsuz mod geç-oyun dengesi |
| 4 | Kart/içerik | 0 | 0 | 3 | 6 ülke/16 olay/10 araştırma/10 başarım doğrulandı |
| 5 | Performans | 0 | 1 | 1 | Halka120, throttle ve ölçüm bu oturumda eklendi |
| 6 | Ses/müzik | 0 | 0 | 3 | WebAudio + kalıcı tercihler çalışır |
| 7 | Kaydet/yükle | 0 | 1 | 2 | İmza/auto/geriye uyumluluk bu oturumda eklendi |
| 8 | Kod kalitesi | 0 | 0 | 3 | Sınır testleri + lint/format kapıları yeşil |
| 9 | Dokümantasyon | 0 | 1 | 2 | README/CHANGELOG/CONTRIBUTING/ARCHITECTURE güncel |
| 10 | PWA/Electron/CI/Dependabot | 0 | 2 | 1 | CI tam sıra; SW güncelleme stratejisi riskli |
| 11 | Diğer (a11y/dil/izlenebilirlik) | 0 | 0 | 3 | axe6/6; EN uyarı seçeneği B uygulandı |

**Toplam: 1 P1, 9 P2, 23 P3.**

---

## 1. Güvenlik

- **[P2] CSP `style-src 'self' 'unsafe-inline'`** — `index.html` meta CSP'si inline
  stile izin veriyor. JS `.style.*` CSSOM yoluyla CSP'ye tabi değildir; `style="…"`
  öznitelik bloğu varsa kaldırılabilir.
  **Öneri:** `grep -n 'style="' index.html` → yoksa `style-src 'self'` olarak dene;
  a11y/e2e turu yeşilse kalıcılaştır. Varsa `style-src-attr 'none'` + sınıfa taşı.
- **[P3] Electron IPC gönderen doğrulaması** — `game-save`/`game-load` her
  renderer'dan kabul eder (şu an tek pencere var).
  **Öneri:** `main.cjs` handler başında `if (event.senderFrame?.url !== indexUrl) return`.
- **[P3] Toast/innerHTML denetimi** — tüm dinamik metinler `escapeHtml`'den
  geçiyor; yine de `showToast` yolu `textContent` mi tekrar doğrulansın (kazaen
  `innerHTML` olması durumuna karşı).
- *Doğrulanan iyi durum:* `script-src 'self'` (inline script yok), Electron
  `contextIsolation+sandbox+will-navigate kilidi`, kayıt checksum'ı + boyut/tuş
  sınırı, içe aktarımda imza doğrulaması **yazmadan önce**; istemci anahtarı
  sınırı README'de dürüstçe yazılı.

## 2. UI/UX

- **[P2] Kapatırken kayıp penceresi** — `beforeunload`/`visibilitychange`
  kaydı yok; ticker her60 sn'de yazdığı için en fazla60 sn ilerleme kaybedilir.
  **Öneri:** `window.addEventListener("beforeunload", () => persistGame(false));`
  (persistGame zaten sessiz; `pagehide` tercih edilebilir).
- **[P3] Sonuç ekranı (REKORLAR) yalnız TR** — EN kabukta da Türkçe; seçilen
  "oyun içeriği Türkçe kalır" uyarısıyla örtüşüyor, kabul edilir.
- **[P3] Yuva silme/yeniden adlandırma yok** — üç sabit yuva + auto; silme
  düğmesi eklenebilir (`localStorage.removeItem` / dosya silme bridge'e).
- *Doğrulanan iyi durum:* mod-duyarlı kurulum ipucu, EN içerik uyarısı (kalıcı),
  REKORLAR ekranı ARIA (aria-modal/describedby), mobil sekmeler, kısayol ipuçları.

## 3. Oynanış

- **[P1] Klavye kısayolu `3` oyunu sessizce donduruyor (doğrulandı).**
  `SHORTCUTS["3"] = "speed-3"` → `select.value = "3"`; hız seçeneği yok (`1/2/4`)
  → değer `""` → `Number("") = 0` → ticker `for (step < 0)` = **0 gün/dakika**;
  toast da "Oyun hızı × olarak ayarlandı." biçiminde bozuk çıkıyor.
  Kbd ipucu "123 hız" ve README `1/2/3` bu hatayı tekrarlıyor.
  **Somut düzeltme:** `src/core/shortcuts.js` → `3: "speed-4"` (3 tuş = 3 kademe:
  1×/2×/4×); `tests/unit/shortcuts.test.js` beklentisini `speed-4` yap; toast
  `elements.speed.value` zaten "4" gösterir; `index.html` kbd ipucu ve README
  "1/2/3 hız (3. kademe 4×)" olarak netleşsin; `applyShortcut`'a
  `if (!elements.speed.value) return;` savunması eklensin. Gate: lint → test → faz1 → ozellikler.
- **[P2] Sonsuz mod geç-oyun dengesi** — rakip geliri `1 + gün/300` ile sonsuz
  büyürken oyuncu geliri sabit çarpanlı kalır; ~300. günden sonra liderlik
  hedefi erişilemez hâle gelebilir.
  **Öneri:**200. günden sonra her50 günde bir tekrarlayan mini-dönüm (gelir +
  küçük istikrar) **veya** oyuncuya da `1 + gün/600`'lük hafif büyüme; simülasyon
  testiyle (günde1 adım×500 gün) skor farkının işaretli kalması doğrulanır.
- **[P3] Zorluk seçimi yalnız rakip AI'ı etkiler** — `playerIncome` çarpanı
  easy1.2 / hard0.88 var ama arayüzde oyuncuya açık anlatılmıyor (danışman/tooltip).
- *Doğrulanan iyi durum:* yenilgi koşulları6 e2e ile korunuyor; challenge eski
 60/220 davranışı testlere bağlı; milestone ödülleri clamp'li; istikrar tabanı
  mod-sevgili (`clampStability`).

## 4. Kart / İçerik

- **[P3] Olay detay metni şablonlaşıyor** — şiddet ölçeği devreye girdiğinde
  `describeEffect` el yazımı metni değiştiriyor ("4 istikrar artır" → "6 istikrar
  kazan"). **Öneri:** en sık20+ sayı içeren8-10 seçim için yer tutuculu el yazımı
  desen (`"{n} {kaynak}"`) veya metni sayıya bağlayan küçük format sözlüğü.
- **[P3] Ülke başlangıç dengesi yeniden gözden geçirilmedi** — altı ülkenin
  para/enerji/gıda/bilim başlangıcı içerik testleriyle sınırlı; oynanış
  dengelemesi (AI'a karşı saat1 zaferi) için simülasyon turu önerilir.
- **[P3] Başarım açıklamaları sabit** — örn. "kuresel-lider"220 puanı sonsuz
  modda da geçerli (bilinçli bırakıldı); açıklama metnine "sonsuz modda da
  sayılır" notu eklenebilir.
- *Doğrulanan iyi durum:*16 olay/10 araştırma/10 başarım benzersiz ve yüklü
  (faz3 içerik kapıları), başarımlar `syncAchievements` ile otomatik açılıyor.

## 5. Performans

- **[P2] Leaderboard + panel innerHTML her render'da yenileniyor** — tarihçe
  imzalandı ama sıralama tablosu her eylemde yeniden kuruluyor (ölçümde ~1 ms
  ama gereksiz DOM).
  **Öneri:** `renderHistory`'deki imza desenini `renderLeaderboard`'a da uygula
  (sıralama imzası: sıra + skor listesi).
- **[P3] Electron'da senkron IPC ile kayıt** — `sendSync` ana süreçte dosya
  yazar; küçük boyutta sorun değil. **Öneri:** `ipcMain.handle` + `invoke`'a
  geçiş (preload API korunur).
- *Doğrulanan iyi durum:* tarihçe halkası120, sparkline imza + ağır rejim
  throttle (200 render →0 çizim, elle doğrulandı), `YeniUfuklarData.perf`
  ölçümü, README performans bölümü.

## 6. Ses / Müzik

- **[P3] Dönm noktası (milestone) için ayrı SFX yok** — olay/başarım/hata
  sesleri var; `showToast("+500")` sessiz. **Öneri:** `playSfx("achievement")`
  çağrısı milestone dalına.
- **[P3] Ses düzeyi yok, yalnız sessize alma** — WebAudio gain parametresiyle
  üç kademeli ses (düşük/orta/yüksek) eklenebilir; tercih anahtarı hazır kalıpla.
- **[P3] Müzik başlangıcı** — `musicEnabled` tıklamadan önce açılamaz (autoplay
  politikası); ilk tıkışta başlatma akışını iki kez (mute/unmute) doğrula.
- *Doğrulanan iyi durum:* dosyasız WebAudio SFX + ortam müziği, `localStorage`
  tercihleri (`yeni-ufuklar-sfx`/`yeni-ufuklar-music`), ses testleri (ui-sound).

## 7. Kaydet / Yükle

- **[P2] Kapatmadan önce son şerit kaydı** — madde2-UI-2 ile aynı düzeltme
  (`pagehide` + persist) hem tarayıcı hem Electron'da60 sn kaybını kapatır.
- **[P3] Yuva silme/dışa aktarılan dosyanın imzası** — dışa aktarma imzalı
  (v2) ✔; eksik olan yalnız arayüzden yuva temizleme.
- **[P3] `savedAt` gösterimi** — sonuç/gösterge "GÜN xx" veriyor; kayıt
  üstüne "son kayıt:14:32" gibi zaman damgası faydalı (payload `savedAt` hazır).
- *Doğrulanan iyi durum:* v2 checksum + auto aynası, eski v1 → challenge +
  yeniden imzalama, geçersiz → nazik hata + auto'ya düşme (final e2e3 kontrol +
  elle test), `parseSave` katmanları, Electron köprüsü v1+v2 birim testli,
  dışa aktarma/İçe aktarma imza doğruluğu.

## 8. Kod Kalitesi

- **[P3] Kaynak regex testlerinin Prettier duyarlılığı** — `\s*` gevşetmeleri
 yle sürdürüldü; CONTRIBUTING'te kural yazılı. Alternatif: kritik kontratlar
  için kaynak yerine **çalışan davranış** testleri tercih edilmeye devam edilsin.
- **[P3] `render.js` uzunluğu** — render + imza/ölçüm tek dosyada (~430 satır);
  bölge sınırları testlerle korunuyor, bölme zorunlu değil.
- **[P3] Klasik script küresel durumu** — `state`/`events` üst düzey `let`;
  ES modüllere geçiş `file://` doğrudan açma desteğini kıracağı için
  **kasıtlı olarak yapılmamalı** (ARCHITECTURE'da gerekçesiyle not edilebilir).
- *Doğrulanan iyi durum:* `npm run lint`/`format:check` yeşil, bölge sınırı
  testleri,116 birim testi, lint kuralları app/test ayrımıyla tutarlı.

## 9. Dokümantasyon

- **[P2] Sürüm numarası0.4.0 + CHANGELOG "Dağıtılmamış"** — mod/milestone/
  imza/a11y işi birikti; yayında0.5.0'ye taşıma unutulabilir.
  **Öneri:** yayın kararında `package.json` version → `0.5.0`, CHANGELOG
  "Dağıtılmamış" başlığını `##0.5.0` + tarihle değiştir, README özetini güncelle.
- **[P3] Ekran görüntüsü/GIF yok** — README'ye2-3 kare (kurulum, mod seçimi,
  REKORLAR ekranı) katkıyı hızlandırır.
- **[P3] Denetim raporunun bağlanması** — bu dosya (`DENETIM-RAPORU.md`)
  README'nin Doğrulama bölümüne "Dönem denetimleri" bağlantısı olarak eklenebilir.
- *Doğrulan iyi durum:* mükerrer bölümler tekilleşti, "tariçesi" hatası sıfır,
  test sayıları dinamik ifadeye çevrildi,10 başarım iddiası doğrulandı,
  CONTRIBUTING + ARCHITECTURE + CHANGELOG yerinde.

## 10. PWA / Electron / CI / Dependabot

- **[P2] Service-worker navigasyon stratejisi = önbellek öncelikli** —
  `request.mode === "navigate"` → `caches.match("./index.html")`; yeni sürüm
  yayında kullanıcı **eski sürümde kalabilir** (yalnız `CACHE_NAME` değişimiyle
  temizlenir — elle bump gerekiyor).
  **Öneri:** navigasyonlarda **network-first + cache fallback** (`fetch` gelmezse
  cache); statik varlıklarda cache-first kalsın; `CACHE_NAME` sürümle birlikte
  otomatik artan bir `APP_VERSION`'a bağlansın.
- **[P2] Build workflow'ları test kapısını çalıştırmıyor** —
  `build-windows/linux.yml` `npm ci` + paketliyor; `e2e.yml` ayrı tetikleyicide.
  **Öneri:** build işlerine `npm run lint && npm test` adımı (e2e'yi opsiyonel
  bırak) eklenmeli ki bozuk sürüm paketlenmesin.
- **[P3] Electron GUI bu denetimde canlı koşulamadı** — ortamda `libgtk-3`
  yok (kök yetkisi yok). Smoke testi **sessiz atlanma** + README elle7 adım
  ile telafi edildi; masaüstünde `npm run test:electron` bir kez koşulmalı.
- *Doğrulan iyi durum:* Dependabot (npm + github-actions, haftalık) eklendi,
  `engines: node>=22`, CI Node22 + tam sıra (faz1-4 → ozellikler → a11y →
  smoke → final), `electron/**` yolları izleniyor, `dependency-audit.yml` ve
  transitive güvenlik testleri mevcut.

## 11. Diğer (a11y / dil / izlenebilirlik)

- **[P3] Ekran okuyucu manuel turu** — axe otomatik6/6; `role`/odak geri
  dönüşü (dialog kapatınca odak) ve klavyeyle tam oyun turu elle test edilmedi.
  **Öneri:** bir kez NVDA/VoiceOver ile kurulum→gün→kayıt turu.
- **[P3] Odak görünür halkası** — `:focus-visible` stilleri taranmadı; kısayol
  turunda sekme sırası doğrulanmalı (axe bunu kural olarak zorunlu kılmıyor).
- *Doğrulan iyi durum:* axe ciddi/kritik0 (kurulum/oyun/rekor), `role=status`
  EN uyarısı, `aria-pressed` ülke seçimleri, `aria-labelledby` diyaloglar,
  `lang` değişimi, kısayolların form alanı koruması (input/textarea/select/
  button/contenteditable).

---

## Önerilen aksiyon sırası (onay bekliyor)

1. **P1-1 hız kısayolu** (`speed-4` + savunma + test/README/ipucu) → lint/test/faz1/ozellikler.
2. **P2 grup1 (ucuz ve riskli değil):** `pagehide` kaydı · leaderboard imzası ·
   milestone SFX · sürüm0.5.0 notu (yayın zamanında).
3. **P2 grup2 (dikkatli):** SW network-first navigasyon + otomatik sürüm etiketi ·
   build workflow test adımı · CSP `style-src` daraltma denemesi ·
   sonsuz mod geç-oyun dengesi (simülasyonlu).
4. **P3'ler** yayın sonrası backlog'a.

*Bu rapor yalnızca öneri içerir; hiçbir düzeltme uygulanmadı.*
