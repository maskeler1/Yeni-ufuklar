# Yeni Ufuklar

Gerçek zamanlı ülke yönetimi ve strateji oyunu.

## Çalıştırma

`index.html` dosyasını güncel bir tarayıcıda aç. Harici paket, derleme adımı veya internet bağlantısı gerekmez.

## Doğrulama

Değişiklik yapmadan önce ve sonra aşağıdaki komutlarla doğrulama yapılır; hepsi birbirini tamamlar ve CI (`.github/workflows/e2e.yml`) aynı sırayı çalıştırır.

### 1) Birim testleri

Node.js 22 veya üstü ile otomatik veri, yapılandırma, kayıt şeması, i18n ve arayüz sesi testleri:

```sh
npm test
```

Şu an **10 dosyada 105 test** koşar (`tests/unit/*.test.js`). Kapsadıkları: veri şeması (ülke/olay/başarım/research sayıları ve sınırları), kayıt doğrulama ve sanitize, i18n sözlük/HTML anahtarı eşleşmesi, klavye kısayolları, danışman, savaş matematiği, rekabetçi AI ve WebAudio ses motoru.

### 2) Statik kod denetimi

```sh
npm run lint        # ESLint (flat config, tüm kaynak + testler)
npm run format:check # Prettier biçim denetimi (formatla için: npm run format)
```

`eslint.config.js` klasik script yapısını bilir: `src/app` dosyaları arasındaki üst düzey global'ler otomatik toplanır, `page.evaluate` geri çağrıları tarayıcı bağlamı olarak değerlendirilir.

### 3) Uçtan uca (e2e) testleri

Sunucu açıkken (ayrı bir terminalde `python3 -m http.server 8080`) Playwright ile tarayıcıda koşar:

```sh
node tests/e2e/faz1.js       # 24 kontrol — kurulum, temel akış, danışman, kayıt
node tests/e2e/faz2.js       # 13 kontrol — araştırma, diplomasi, olaylar
node tests/e2e/faz3.js       # 16 kontrol — veri bütünlüğü, başarımlar, tarihçe, rakip AI
node tests/e2e/faz4.js       # 17 kontrol — ses, kayıt göstergesi, sonuç ekranı, PWA
node tests/e2e/final.js      # 18 kontrol — tam oyun akışı ve kayıt bozulmaları
node tests/e2e/ozellikler.js # 33 kontrol — 16 maddelik özellik listesi (savaş, rakip
                             #   kişilikleri, +6 olay, mobil sekmeler, otomatik yuva,
                             #   hile önlemi, çöp veri temizliği, i18n ...)
```

Toplam **121 e2e kontrolü**. `ozellikler.js` her yeni özellik için "Madde N/16" bloğu ile büyür.

### CI

GitHub Actions (`e2e.yml`) her push'ta `npm run lint` → `npm test` → altı e2e dosyasını sırayla koşar; biri kırmızı olursa iş reddedilir.

Oyun verileri `src/data/`, temel zamanlama ve kayıt sabitleri `src/core/game-config.js` altında tutulur. Tarayıcıda doğrudan açma desteği için bu dosyalar `index.html` içinde oyun kodundan (`src/app/core.js`, `src/app/render.js`, `src/app/actions.js`) önce yüklenir.

## Windows uygulaması oluşturma

Windows kurulum dosyasını (`Yeni Ufuklar Setup`) ve taşınabilir `.exe` dosyasını üretmek için Node.js 22 veya üstünü kurup proje klasöründe çalıştır:

```sh
npm ci
npm run dist:win
```

Dosyalar `dist/` klasörüne çıkar. GitHub Actions da `main` dalına masaüstü uygulama değişikliği geldiğinde Windows paketlerini otomatik üretir; başarılı çalışmanın **Artifacts** bölümünden 30 gün içinde indirilebilir. Uygulama imzasız olduğu için Windows ilk açılışta yayıncı uyarısı gösterebilir.

## Oynanış zamanı

- Varsayılan hızda 1 oyun günü 1 gerçek dakikadır.
- 30 gerçek dakika 30 oyun gününe, 60 gerçek dakika 60 oyun gününe karşılık gelir.
- Hız seçeneği 2× veya 4× olduğunda oyun zamanı aynı oranda hızlanır.

## Yeni özellikler (0.4.0)

- **Savaş sistemi:** Diplomasi kartından rakibe saldır (¤150 · ⚡40), 5 gün bekleme, %25 ganimet (`src/core/war.js`).
- **Rakip kişilikleri:** Agresif/diplomatik/teknoloji liderleri yatırım tercihini etkiler; profilde rozet olarak görünür (`src/core/rival-ai.js`).
- **16 ulusal olay:** Liman grevi, küresel finansman, teknoloji sızıntısı, spor zaferi, madencilik keşfi, siber saldırı dâhil 16 rastgele gelişmeler (`src/data/random-events.js`).
- **Mobil sekmeler:** 600 px altında yan paneller Yönetim/Gelişim/Dünya sekmelerine bölünür.
- **Otomatik yuva:** Her kayıtla `auto` yuvasına güvenlik kopyası yazılır; yuva listesinden yüklenebilir (Electron dâhil).
- **Hile önlemi:** Konsol veya bozuk kaynaktan gelen imkânsız değerler (hane, istikrar, bina, gün) her tikte ve kayıt/yüklemede sınırlandırılır; bilinmeyen anahtarlar ayıklanır.
- **Çift dilli kabuk:** Üst çubuk, paneller ve diyaloglar TR/EN (`data-i18n`); dil düğmesi tercihi tarayıcıda saklar. Oyun içeriği Türkçe kalır.
- **Dönem sonu ekranı:** Zafer/yenilgi durumunda sıralama, güç puanı, gün ve başarım istatistikleriyle sonuç ekranı; yeniden oynama ve kapatma seçenekleri.
- **Ses efektleri ve müzik:** WebAudio ile dosyasız SFX ve kapatılabilir ortam müziği; üst çubuktan sessize alma, tercihler tarayıcıda saklanır.
- **Kayıt göstergesi:** Üst çubukta "✓ Y1 · GÜN xx" biçiminde son kaydedilen yuva/gün göstergesi.
- **PWA ikonları:** 192/512 px üretilmiş PNG ikonlar; uygulama artık kurulabilir.
- **Kaynak tariçesi:** Hazine, enerji, gıda ve bilimin gün gün değişimini gösteren canlı trend grafikleri (`src/core/history.js`). Son 60 günlük veri kayıt dosyalarında saklanır.
- **Başarı sistemi:** On başarım oyun içinde otomatik açılır ve panelde takip edilir (`src/data/achievements.js`, `src/core/achievements.js`).
- **Klavye kısayolları:** `Boşluk` duraklat/devam, `1`/`2`/`3` hız, `S` kaydet, `L` yükle (`src/core/shortcuts.js`). Metin girerken veya açık bir pencerede kısayollar devre dışıdır.
- **Strateji danışmanı:** Gıda, enerji, istikrar, hazine, araştırma ve ticaret durumlarına göre önceliklendirilmiş günlük öneriler (`src/core/advisor.js`).

## Oynanış zamanı

- Varsayılan hızda 1 oyun günü 1 gerçek dakikadır.
- 30 gerçek dakika 30 oyun gününe, 60 gerçek dakika 60 oyun gününe karşılık gelir.
- Hız seçeneği 2× veya 4× olduğunda oyun zamanı aynı oranda hızlanır.

## Yeni özellikler (0.4.0)

- **Dönem sonu ekranı:** Zafer/yenilgi durumunda sıralama, güç puanı, gün ve başarım istatistikleriyle sonuç ekranı; yeniden oynama ve kapatma seçenekleri.
- **Ses efektleri:** WebAudio ile dosyasız SFX (başarım, olay, hata, kayıt); üst çubuktan sessize alma, tercih tarayıcıda saklanır.
- **Kayıt göstergesi:** Üst çubukta son kaydedilen günü gösteren canlı "✓ GÜN xx" göstergesi.
- **PWA ikonları:** 192/512 px üretilmiş PNG ikonlar; uygulama artık kurulabilir.

- **Kaynak tariçesi:** Hazine, enerji, gıda ve bilimin gün gün değişimini gösteren canlı trend grafikleri (`src/core/history.js`). Son 60 günlük veri kayıt dosyalarında saklanır.
- **Başarı sistemi:** Sekiz başarım (ilk beş gün, mimar, bilim ordusu, bilgelik, huzur ülkesi, zengin hazine, yolun yarısı, küresel lider) oyun içinde otomatik açılır ve panelde takip edilir (`src/data/achievements.js`, `src/core/achievements.js`).
- **Klavye kısayolları:** `Boşluk` duraklat/devam, `1`/`2`/`3` hız, `S` kaydet, `L` yükle (`src/core/shortcuts.js`). Metin girerken veya açık bir pencerede kısayollar devre dışıdır.
- **Strateji danışmanı:** Gıda, enerji, istikrar, hazine, araştırma ve ticaret durumlarına göre önceliklendirilmiş günlük öneriler (`src/core/advisor.js`).

## Oynanış

- Altı başlangıç ülkesi arasından seçim yap.
- Kolay, normal veya zor rakip seviyesini belirle.
- Oyun zamanı gerçek zamanlı akar; üst çubuktan duraklatabilir ve hızı değiştirebilirsin.
- **Kaydet** ve **Yükle** düğmeleriyle ilerlemeni aynı tarayıcı ve cihazda sakla.
- Klavye kısayollarıyla hızlıca duraklat, hız değiştir, kaydet ve yükle.
- Kaynak tariçesini takip et, başarımları aç ve danışman önerilerini uygula.
- Hazine, enerji, gıda ve bilim her oyun gününde değişir.
- Sanayi, enerji, tarım ve araştırma yatırımlarını başkent, kuzey veya güney bölgesine yerleştir.
- Araştırma ağacında teknolojilerin kilidini aç; ön koşulları ve kaynak maliyetlerini gözet.
- Rastgele ulusal gelişmelerde karar vererek kaynaklarını ve istikrarını yönet.
- Rakip ülkelerle ticaret, saldırmazlık paktı ve bilim ittifakı kur.
- Bilgisayar rakipleri kaynaklarına göre yatırım yapar ve zorluk seviyesine göre farklı hızda gelişir.
- Liderlik tablosunda rakiplerinin güç endeksini takip et.
- 60 gün içinde 220 güç puanına ulaşıp ilk sıraya çık veya dönem sonunda lider ol.

Haritadaki kıta biçimleri ve ülke konumları temsili bir görselleştirmedir; ülke istatistikleri de oynanış dengesi için sadeleştirilmiştir.
