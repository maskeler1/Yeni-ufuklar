# Bütünsel Denetim Raporu — 20 Faz Paketi (main @ `31515df`)

**Tarih:** 2026-12-12 · **Kapsam:** güvenlik · UI/oynanış · kartlar · performans ·
ses · kaydetme · kod · doküman · diğer · **Yöntem:** kod okuması, tam test turu
(lint,143 birim, faz1-4/ozellikler/a11y/final/gorsel e2e, `format:check`), CI
sırasının yerel doğrulaması.

**Güncelleme (aynı gün):** kullanıcı onayı alındı → P1-1 (sonuç ekranı +
durum çubuğu + yenilgi metinleri i18n), P1-2 (README), P1-3 (bu raporun
yenilenmesi) ve P3-9 (CHANGELOG özeti) **uygulandı**. P2-4/5/6 (branch,
push/PAT, Dependabot) **karar + kimlik bekliyor**; P3-7/8/10/11 not olarak
kaldı.

---

## 1. Yeşil olanlar (doğrulandı, değişiklik gerekmiyor)

| Alan | Durum |
| --- | --- |
| Lint / biçim | `eslint` ✅ · `prettier --check` ✅ "All matched files use Prettier code style" |
| Birim test | **143/143** |
| E2e (CI sırası) | faz1 **30/30** · faz2 **21/21** · faz3 **20/20** · faz4 **19/19** · ozellikler **55/55** · a11y **6/6** · final **21/21** |
| Görsel regresyon | gorsel **13/13** (yerel; CI'da yok — bilinçli) |
| Electron duman | yerelde **atlandı** (GUI ortamı yok — modül tasarım gereği sessiz atlar); CI'da koşar |
| Güvenlik | CSP sürekliliği (dış kaynak yok), tüm dinamik HTML `escapeHtml` (34+3 kullanım), kayıt imzalama/verify (`signPayload`/`verifyPayload`), import boyut+şekil denetimi, **dış ağ çağrısı yok** (telemetry hariç — o da yalnız `localStorage`) |
| Kaydetme | v3 + imza; v1/v2 sorunsuz göç (üst düzey kronik taşınması FAZ16'da düzeltildi); rekorlar/ Challenge/ senaryo anahtarları STATE_KEYS'te; otomatik yuva yedekleme |
| Telemetri | **varsayılan kapalı**, yerel,100 giriş halkası, ağ yok |
| PWA | önbellek stratejisi net (önce ağ + arka plan güncelleme; çevrimdışı önbellek; ad `index.html` türünden), "yeni sürüm hazır" bildirimi, çevrimdışı açılış testli |
| Çift dil | olay/başarım/danışman/araştırma/proje içerikleri TR+EN; `#lang-notice` uyarısı kaldırıldı |
| Modlar |5 mod (sonsuz/meydan okuma/sandbox/hikâye/hayatta kalma); hikâye30. gün sonu + sonuç ekranı, hayatta kalma15+ her3 gün istikrar −2 (testli) |

---

## 2. Eksikler — öncelik sırasıyla (onay bekliyor)

### P1 — İşlevsel boşluklar ✅ uygulandı (P1-1/2/3)

1. **Sonuç ekranı ve durum çubuğu metinleri statik Türkçe.**
   `showResultScreen` "ZAFER"/"DÖNEM BİTTİ"/"Dünya lideri sensin"/"Sıralama"/
   "Güç puanı"/"Başarım"/"Gün" satırları, `DEFEAT_LABELS` ("Devlet çöktü"…) ve
   durum çubuğu "CANLI/DURAKLATILDI/DÖNEM BİTTİ" i18n'den geçmiyor (i18n'de
   `result.title` anahtarları VAR ama actions kullanmıyor).
   **Öneri:** `result.kickerZafer/kickerEnd/winTitle/winLose/statRank/statScore/
   statDay/statAchievements`, `defeat.collapse/bankruptcy/uprising`, `status.live/
   paused/ended` anahtarları (TR+EN) + `DEFEAT_LABELS` karşılıkları; ilgili
   satırlar `i18n.t` ile; gate: faz2/final + madde genişletmesi.

2. **README "Yeni özellikler (0.5.0 özeti)" bölümü20 fazı yansıtmıyor.**
   Kronik paneli, bildirimler, casusluk, hizipler, ticaret rotaları, krizler,
   dashboard, tema/paletler, öğretici,25 başarım, challenge/rekor profili,
   başlangıç senaryoları, çift dilli içerik, telemetri, PWA bildirimi,
   hikâye/hayatta kalma modları listelenmiyor.
   **Öneri:** bölümü16–20 satırlık güncel listeyle yenile + "Doğrulama"
   bölümüne `gorsel.js` satırını ekle.

3. **`DENETIM-RAPORU.md` eski pakete ait** (main @ `dfa5d3e`,116 birim) —
   bugünkü143 birim/20 faz gerçeğini yansıtmıyor.
   **Öneri:** bu raporla değiştir (arşiv olarak `DENETIM-RAPORU-eski.md`
   yapılabilir).

### P2 — Süreclilik / repo yönetimi ⏳ karar + PAT bekliyor

4. **Branch kararı uygulanmadı:** `feat/20-ozellik` hiç oluşturulmadı;
   F1–F20 commit'leri (24 adet) `main` üzerinde.
   **Öneri (seçenek A):** main'de kalsın, karardan vazgeçildi olarak
   kayıtla. **(seçenek B):** `git branch feat/20-ozellik` ile mevcut
   commit'lere retro branch aç, main'i `origin/main`'a taşı (push onayıyla).

5. **Push yok:** yerel `main` origin/main önünde **24 commit**; yeni PAT
   verilmedi. Onay + geçerli token gelmeden push yapılmaz (askpass ile,
   ortama yazılmaz, işlem sonrası silinir).

6. **Dependabot PR #1/#2/#3** birleştirme onayı bekliyor.

### P3 — Kalite / süreklilik (P3-9 ✅ uygulandı;7/8/10/11 not)

7. **Electron duman testi yerelde atlandı** (GUI yok). CI koşar; yerelde
   tam doğrulama istenirse `xvfb-run npm run test:electron` denenebilir.

8. **`gorsel.js` CI'da koşmuyor** (yalnız yerel). OS/font bağımlı
   determinism riski nedeniyle bilinçli karar; istenirse e2e.yml'e eklenebilir
   (önerim: eklenmesin, yerel kalsın).

9. **CHANGELOG "Dağıtılmış" bölümü yalnız FAZ19 notu içeriyor** — F1–F18 ve
   F20 için tek satırlık özet yok.
   **Öneri:** paket başlığı altında10–12 maddelik özet ekle.

10. **Bazı küçük etiketler hâlâ statik TR:** yatırım notu altındaki
    "Başarım" span'leri (actions sonuç ekranı,2 yer), olay-penceresi
    "karar" buton metni i18n'de (✅) fakat `describeEffect` kalıbı hariç
    kronik filtre etiketlerinin bir kısmı (`#kronik-type` option metinleri
    data-i18n ile ✅ — doğrulandı). Kalan: sonuç ekranı satırları (madde1).

11. **Kozmetik:** FAZ20 commit mesajında "istihar" yazım hatası (geçmişte,
    kod etkisi yok).

---

## 3. Önerilen uygulama sırası (onayınızla)

| Sıra | İş | Kapsam | Gate |
| --- | --- | --- | --- |
| 1 | P1-1 sonuç ekranı/durum çubuğu i18n | i18n + actions + `DEFEAT_LABELS` | lint + unit + faz2 + final |
| 2 | P1-2 README güncelle | README | format:check |
| 3 | P1-3 rapor tazele | bu dosya → `DENETIM-RAPORU.md` | — |
| 4 | P3-9 CHANGELOG özeti | CHANGELOG | — |
| 5 | P2-4/5/6 branch + push + Dependabot | sizin kararınız + PAT | push onayı |

**Onay:** sıradaki1–5'i uygulamamı ister misiniz (hangileri)? Yoksa yalnız
belirli maddeleri mi alalım?
