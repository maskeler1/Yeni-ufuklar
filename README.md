# Yeni Ufuklar

Gerçek zamanlı ülke yönetimi ve strateji oyunu.

## Çalıştırma

`index.html` dosyasını güncel bir tarayıcıda aç. Harici paket, derleme adımı veya internet bağlantısı gerekmez.

## Testler

Node.js 22 veya üstü ile otomatik veri ve yapılandırma testlerini çalıştır:

```sh
npm test
```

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
