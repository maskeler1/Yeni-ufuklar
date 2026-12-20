# NOVA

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

`tests/unit/*.test.js` altındaki tüm birim testleri koşar: veri şeması (ülke/olay/başarım/research sayıları ve sınırları), kayıt doğrulama ve sanitize, i18n sözlük/HTML anahtarı eşleşmesi, mod altyapısı, klavye kısayolları, danışman, savaş matematiği, rekabetçi AI ve WebAudio ses motoru. **Güncel test sayısı CI çıktısında raporlanır.**

### 2) Statik kod denetimi

```sh
npm run lint        # ESLint (flat config, tüm kaynak + testler)
npm run format:check # Prettier biçim denetimi (formatla için: npm run format)
```

`eslint.config.js` klasik script yapısını bilir: `src/app` dosyaları arasındaki üst düzey global'ler otomatik toplanır, `page.evaluate` geri çağrıları tarayıcı bağlamı olarak değerlendirilir.

### 3) Uçtan uca (e2e) testleri

Sunucu açıkken (ayrı bir terminalde `python3 -m http.server 8080`) Playwright ile tarayıcıda koşar:

```sh
node tests/e2e/faz1.js       # kurulum, mod seçimi, temel akış, danışman, kayıt
node tests/e2e/faz2.js       # zafer/yenilgi koşulları, araştırma, diplomasi, olaylar
node tests/e2e/faz3.js       # veri bütünlüğü, başarımlar, dönüm noktaları, rakip AI
node tests/e2e/faz4.js       # ses, kayıt göstergesi, sonuç ekranı, PWA
node tests/e2e/final.js      # tam oyun akışı ve kayıt bozulmaları
node tests/e2e/ozellikler.js # "Madde N/20" özellik listesi (20 faz paketi imza kontrolleri)
node tests/e2e/a11y.js       # axe-core: kurulum/oyun/rekor ekranı (ciddi ihlal yok)
node tests/e2e/electron-smoke.js # Electron GUI dumanı (başlatılamazsa atlanır)
node tests/e2e/gorsel.js     # görsel regresyon:5 ekran PNG + determinism (yerel; CI'da yok)
```

Her dosya kendi kontrol sayısını raporlar; **güncel toplam ve ayrıntılar CI çıktısında görünür**. `ozellikler.js` her yeni özellik için "Madde N/20" bloğu ile büyür; `gorsel.js` yerel görsel regresyonu CI dışı koşar.

### CI

GitHub Actions (`e2e.yml`) her push'ta `npm run lint` → `npm test` → e2e dosyalarını sırayla koşar (faz1–4, ozellikler, a11y, electron-smoke, final); biri kırmızı olursa iş reddedilir. Katkı ve mimari notları: [`CONTRIBUTING.md`](CONTRIBUTING.md), [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

Oyun verileri `src/data/`, temel zamanlama ve kayıt sabitleri `src/core/game-config.js` altında tutulur. Tarayıcıda doğrudan açma desteği için bu dosyalar `index.html` içinde oyun kodundan (`src/app/core.js`, `src/app/render.js`, `src/app/actions.js`) önce yüklenir.

## Windows uygulaması oluşturma

Windows kurulum dosyasını (`NOVA Setup`) ve taşınabilir `.exe` dosyasını üretmek için Node.js 22 veya üstünü kurup proje klasöründe çalıştır:

```sh
npm ci
npm run dist:win
```

Dosyalar `dist/` klasörüne çıkar. GitHub Actions da `main` dalına masaüstü uygulama değişikliği geldiğinde Windows paketlerini otomatik üretir; başarılı çalışmanın **Artifacts** bölümünden 30 gün içinde indirilebilir. Uygulama imzasız olduğu için Windows ilk açılışta yayıncı uyarısı gösterebilir.

## Electron elle duman testi

Otomatik duman testi: `npm run test:electron` (başsız Linux'ta `xvfb-run -a npm run test:electron`). Electron başlatılamıyorsa test sessizce atlar ve elle adımlar devreye girer:

1. `npm start` — pencere açılır, kurulum ekranı ve mod seçimi görünür.
2. Bir ülke seç, modu **Sonsuz / Challenge / Sandbox** olarak değiştir → **Oyna**.
3. Birkaç gün ilerlet, **Kaydet** → üst çubukta "✓ Y1 · GÜN xx" göstergesi belirir.
4. **Yükle** → aynı gün ve kaynaklar geri gelir; oyun duraklatılmış olarak açılır.
5. **Araçlar → Dışa aktar / İçe aktar** ile aynı kaydı dosya olarak indir/yükle; **Kayıt kodunu al / Koddan yükle** ile kodu panoya kopyalayıp başka yere yapıştırabilirsin (sunucuya hiçbir şey gönderilmez).
6. Uygulamayı kapat-aç → son kaydı aynı yuvadan yükleyebilirsin; hedef paneli seçili modun etiketini gösterir ("SONSUZ" veya "60 GÜN").
7. Kayıt dosyalarını (`userData/saves/slot-*.json`) incele: `"version": 3` ve `"checksum"` alanları vardır; `state.mode` korunur.

## Oynanış zamanı

- Varsayılan hızda 1 oyun günü 1 gerçek dakikadır.
- 30 gerçek dakika 30 oyun gününe, 60 gerçek dakika 60 oyun gününe karşılık gelir.
- Üst çubuktaki hız seçicide **1× / 2× / 3× / 4×** kademeleri vardır; oyun zamanı seçilen kadeye göre aynı oranda hızlanır (60 günlük challenge 4×'te yaklaşık 15 dakikada biter).
- **Sonraki olaya atla** düğmesi, olayın gününe kadar günü gün öne alır (en fazla 8 adım; olay tetiklenince oyun duraklar).
- Enerji ve gıda999 tavanına dayanmaz: 600 stok eşiğinin üstündeki fazla ihracata çevrilir, ordu bakımı ve ticaret anlaşmaları bu geliri besler. **İhracat payı** (Ekonomi → Ekonominin nabzı) enerji ve gıda için ayrı ayrı %100 / %75 / %50 / %25 / %0 seçilir; varsayılan %100. Satılmayan pay stokta birikir (en çok 999).

## Performans

- Gün akışı gerçek zamanlıdır; ticker her gerçek dakikada hız seçimi kadar (1×/2×/3×/4×) gün ilerletir.
- Tarihçe halkası son **120 gün**le sınırlıdır; kayıt dosyaları bu yüzden sabit boyutludur.
- Grafik (sparkline) çizimi içerik değişmedikçe tekrarlanmaz; **4× hızda ve 200+ gün**de yeniden çizim **2 saniyede bire** kısıtlanır (kademeler2×/3×/4× için de geçerlidir).
- Ölçüm: oyun açıkken konsolda `YeniUfuklarData.perf` — `lastRenderMs` (son tam çizim), `lastHistoryMs` (son grafik çizimi), `renders` / `historyDraws` sayaçları. Elle kontrol: 200+ güne atla,4× hızı aç ve tıklayarak menüleri gez; `historyDraws` `renders`'tan belirgin şekilde yavaş artmalı, `lastRenderMs` tek haneli milisaniyelerde kalmalı.

## Oyun modları

- **Sonsuz (varsayılan):** Gün sınırsız akar; zafer yok. Anlık hedef liderlik tablosunda 1. sıraya yükselmektir ve hedef panelinde canlı gösterilir. Yenilgi koşulları: istikrar 0 (devlet çöktü), 7 gün boş hazine (iflas), 7 gün düşük istikrar (halk ayaklanması) — sonunda krallık istatistikleri (rekorlar) ekranı açılır.
- **Challenge:** 60 günlük dönem — 1000 güç puanına ulaşıp 1. sıradaysan erken zafer; ulaşamasan da 60. günde 1. sıradaysan dönem sonu zaferi; yenilgi yok. İyi oynayan bir oyuncu normal zorlukta zaferi genellikle 45-60. günler arasında alır.
- **Sandbox:** Sonsuz ve yenilgisiz serbest oyun.
- **Hikâye:** 30 günlük kampanya — gün limiti dolunca "Hikâye tamamlandı" sonucu; yenilgi koşulları aktif.
- **Hayatta kalma:** Sonsuz mod +15. günden sonra düzenli istikrar baskısı (her 3 günde −2); yenilgi koşulları aktif.
- Tüm modlarda 30/60/100/150/200. gün dönüm noktaları ödül verir; gün ilerledikçe rakip AI hızı ve olay şiddeti artar.

## Yeni özellikler (0.5.0 özeti —20 faz paketi)

- **Kronik paneli + bildirimler:** olay/kriz/savaş günlüğü, filtreler, susturulabilir uyarılar.
- **Casusluk, hizipler, ticaret rotaları, krizler:** istihbarat şeridi,4 bakanlı hizip sistemi, gelir rotaları, dönemsel kriz mekaniği.
- **Dashboard:** dönem trendleri, hizip/rakip listeleri, grafik performans kısıtı.
- **Tema/paletler (6 ülke), öğretici paneli,25 başarım (kategori/gizli maskeli), challenge + rekor profili, başlangıç senaryoları (kriz/zengin).**
- **Çift dilli içerik (TR+EN):** olay, başarım, danışman, araştırma ve proje metinleri; sonuç ekranı/durum çubuğu dahil arayüz i18n.
- **Telemetri:** yerel hata günlüğü (varsayılan kapalı, ağ yok) + profil üzerinden dışa aktarma.
- **PWA:** net önbellek stratejisi, "yeni sürüm hazır" bildirimi, çevrimdışı açılış testi.
- **Modlar (5):** sonsuz, challenge, sandbox, **hikâye (30 gün)**, **hayatta kalma (istihbarat baskısı)**.
- **Kayıt:** v3 şema + imza; v1/v2 sorunsuz göç (kronik dahil); `tests/e2e/gorsel.js` görsel regresyon.
- **Denetim turu (0.5.0):** klavye kısayolu `3` hatası, kapatırken son dakika kaydı, CSP `style-src 'self'`, CI lint kapısı ve Electron'da asenkron IPC korunur.

Ayrıntılı sürüm notları: [`CHANGELOG.md`](CHANGELOG.md).

## Oynanış

- Altı başlangıç ülkesi arasından seçim yap.
- Kolay, normal veya zor rakip seviyesini belirle.
- Oyun zamanı gerçek zamanlı akar; üst çubuktan duraklatabilir ve hızı değiştirebilirsin (1×/2×/3×/4×) ya da **Sonraki olaya atla** ile günü öne alırsın.
- **Kaydet** ve **Yükle** düğmeleriyle ilerlemeni aynı tarayıcı ve cihazda sakla.
- **Klavye kısayolları:** `Boşluk` duraklat/devam, `1`/`2` hız (1×/2×; **3× ve 4× yalnız hız seçiciden**), `S` kaydet, `L` yükle. `3` tuşu hız seçmez.
- **Panel grupları:** soldaki dikey simge çubuğunda altı grup vardır — `Shift+1`…`Shift+6` ile ekonomi, devlet, ordu, diplomasi, araştırma ve kayıtlar. Açık gruba tekrar basmak paneli kapatır; `ESC` da kapatır ve harita tüm genişliği doldurur (hiçbir genişlikte boş hücre kalmaz).
- Kaynak tarihçesini takip et, başarımları aç ve danışman önerilerini uygula.
- Hazine, enerji, gıda ve bilim her oyun gününde değişir.
- Sanayi, enerji, tarım ve araştırma yatırımlarını başkent, kuzey veya güney bölgesine yerleştir.
- Araştırma ağacında teknolojilerin kilidini aç; ön koşulları ve kaynak maliyetlerini gözet.
- Rastgele ulusal gelişmelerde karar vererek kaynaklarını ve istikrarını yönet.
- Rakip ülkelerle ticaret, saldırmazlık paktı ve bilim ittifakı kur.
- Bilgisayar rakipleri kaynaklarına göre yatırım yapar ve zorluk seviyesine göre farklı hızda gelişir.
- **Araçlar menüsü:** dosya olarak indir/yükle (`Dışa aktar` / `İçe aktar`) ve **kayıt kodu** ile taşıma (`Kayıt kodunu al` → panoya kopyala, `Koddan yükle` → yapıştır). Kayıt yalnız tarayıcının yerel deposunda tutulur; **sunucu tarafı kayıt yoktur**. Kayıt kodu sıkıştırılmış tek satırdır (`NOVA1:` ile başlar; 1. günde ~42 bin, 60. günde ~68 bin karakter — eski JSON kodunun dörtte biri kadar). Eski JSON kodları ve kayıt dosyaları yüklenmeye devam eder. Kod ve dosya imzalı olduğundan aynı tarayıcıda/cihazda geri yüklenir.
- **Araştırma ağacı:**12 konu; basılamayan düğme "Araştır" yazmaz, nedenini (ön koşul adı veya **eksik bilim/hazine sayısını**) düğmede bir kez gösterir; ikinci bir eksik varsa (ör. bilimin yanında hazine) kartta yalnız o yazar. Katmanlar ızgarada dizilir: kartlar masaüstünde en az ~230 px genişlikte kalır, telefonda tek sütuna iner. En ucuz konu ilk gün açılabilir.
- **İçerik:**32 rastgele olay (son3 olay kısa aralıkta tekrar etmez),6 yatırım türü,12 araştırma.
- Liderlik tablosunda rakiplerinin güç endeksini takip et.
- Challenge modunda 60 gün içinde 1000 güç puanına ulaşıp 1. sıraya çıkarak (ya da 60. günde 1. sırada kalarak) zafer kazan; sonsuz modda hedef liderlik tablosunda 1. sıraya yükselmektir.

Haritadaki kıta biçimleri ve ülke konumları temsili bir görselleştirmedir; ülke istatistikleri de oynanış dengesi için sadeleştirilmiştir.

## Kayıt bütünlüğü

- Her kayıt ve dışa aktarılan dosya, istemci tarafında üretilen gizli bir anahtarla bağlanan bir sağlama kodu (checksum) ile imzalanır (`src/core/save-integrity.js`); otomatik yuva da aynı imzayı taşır ve yüklemede doğrulanır.
- Bozuk, değiştirilmiş veya imzası eşleşmeyen kayıt reddedilir; arayüz nazikçe uyarır ve varsa otomatik yuvadaki son geçerli kayda düşer.
- Eski kayıtlar (imzasız, `version: 1`) açılışta kabul edilir; `mode` alanı yoksa challenge olarak yorumlanır ve sonraki kayıtta kendiliğinden imzalanır.
- **Dürüst sınır:** Anahtar tarayıcının kendi deposundadır — konsol/erişim yetkisi olan bir saldırgan kaydı düzenleyip yeniden imzalayabilir. Bu koruma bozuk veriyi ve yeniden imzalanmamış düzenlemeleri yakalar; **kriptografik hile önleme değildir**. "Hile önlemi" kapsamındaki imkânsız değer sınırlandırması da aynı şekilde yalnız istemci tarafında çalışır.

## PWA ve çevrimdışı kullanım

- **Önbellek stratejisi (net):** çevrimiçiysen **önce ağ** (her yüklemede
  güncel HTML/JS gelir, yanıt arka planda önbelleğe yazılır); çevrimdışıysan
  **önbellek**, navigasyonda `index.html` yedeği. Önbellek adı `index.html`
  içeriğinden türetilir — HTML değişince install yeni adla kurulur, activate
  eskisini siler (elle sürüm artışı gerekmez).
- **Yeni sürüm hazır:** yeni service worker indirilip devralmaya hazır
  olduğunda oyun içi bildirim çıkar ("Yeni sürüm hazır — sayfayı yenilemek
  için F5.").
- **Çevrimdışı doğrulama:** faz4 ve ozellikler madde19 çevrimdışı açılışı
  tarayıcıda test eder (`page.context().setOffline`).
