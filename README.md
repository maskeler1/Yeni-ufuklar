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
node tests/e2e/faz1.js       # kurulum, temel akış, danışman, kayıt
node tests/e2e/faz2.js       # yenilgi koşulları (zafer yok), araştırma, diplomasi, olaylar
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

## Tauri 2 uygulamaları (bilgisayar ve telefon)

Oyunun kodu değişmeden Tauri 2 ile Windows, macOS, Linux ve Android paketleri de üretilir. GitHub'da **Actions → Tauri apps (desktop + Android)** çalışmasının **Artifacts** bölümünden indirilir. iOS projesi hazırdır; son derleme Xcode'lu bir Mac'te yapılır. Ayrıntılar ve iOS adımları: [docs/TAURI.md](docs/TAURI.md).

## Electron elle duman testi

Otomatik duman testi: `npm run test:electron` (başsız Linux'ta `xvfb-run -a npm run test:electron`). Electron başlatılamıyorsa test sessizce atlar ve elle adımlar devreye girer:

1. `npm start` — pencere açılır, kurulum ekranı görünür.
2. Bir ülke seç → **Oyna**.
3. Birkaç gün ilerlet, **Menü → Kaydet** → üst çubukta "✓ GÜN xx" göstergesi belirir.
4. **Menü → Yükle** → aynı gün ve kaynaklar geri gelir; oyun duraklatılmış olarak açılır.
5. **Menü → Dışa aktar / İçe aktar** ile aynı kaydı dosya olarak indir/yükle; **Kayıt kodunu al / Koddan yükle** ile kodu panoya kopyalayıp başka yere yapıştırabilirsin (sunucuya hiçbir şey gönderilmez).
6. Uygulamayı kapat-aç → son kaydı yükle; oyuna dönüşte "Masanda kararlar bekliyor" penceresi en çok 3 kartla bir kez açılır.
7. Kayıt dosyalarını (`userData/saves/slot-*.json`) incele: `"version": 3` ve `"checksum"` alanları vardır; `state.mode` korunur.

## Oynanış zamanı

- Varsayılan hızda 1 oyun günü 1 gerçek dakikadır.
- 30 gerçek dakika 30 oyun gününe, 60 gerçek dakika 60 oyun gününe karşılık gelir.
- Üst çubuktaki hız seçicide yalnız iki kademe vardır (0.43.0): **1×** hızda bir oyun günü 1 dakika, **2×** hızda 30 saniye sürer.
- Olaylar kendiliğinden gelir; eski "Sonraki olaya atla" düğmesi kaldırıldı.
- Gıda 999 tavanına dayanmaz: 600 stok eşiğinin üstündeki fazla ihracata çevrilir, ordu bakımı ve ticaret anlaşmaları bu geliri besler. **İhracat payı** (Ekonomi grubu) gıda için %100 / %75 / %50 / %25 / %0 seçilir; varsayılan %100. Satılmayan pay stokta birikir (en çok 999). Stok fazlası satıldığı için tavanda duruyorsa üst çubuktaki kaynak kartı bunu küçük bir notla söyler.
- Enerji kaynağı 1. aşamada (0.7.0) kaldırıldı; ayrıntı aşağıda "Ekonomi çekirdeği".
- Takvimde oyun 1 Ocak'ta başlar; 1 gün 1 takvim günüdür, bir yıl 365 gündür (2. aşama, aşağıda "Mevsimler ve coğrafya").

## Performans

- Gün akışı gerçek zamanlıdır; ticker 1× hızda her gerçek dakikada bir, 2× hızda her 30 saniyede bir gün ilerletir.
- Tarihçe halkası son **120 gün**le sınırlıdır; kayıt dosyaları bu yüzden sabit boyutludur.
- Grafik (sparkline) çizimi içerik değişmedikçe tekrarlanmaz; **2× hızda ve 200+ gün**de yeniden çizim **2 saniyede bire** kısıtlanır.
- Ölçüm: oyun açıkken konsolda `YeniUfuklarData.perf` — `lastRenderMs` (son tam çizim), `lastHistoryMs` (son grafik çizimi), `renders` / `historyDraws` sayaçları. Elle kontrol: 200+ güne atla, 2× hızı aç ve tıklayarak menüleri gez; `historyDraws` `renders`'tan belirgin şekilde yavaş artmalı, `lastRenderMs` tek haneli milisaniyelerde kalmalı.

## Oyun modu

Oyunda zafer koşulu, sıralama ve rakip puan yarışı yoktur; oyun düz akar ve ülkeni ayakta tutarsın. Diğer ülkeler diplomasi, ticaret ve savaş için oyunda kalır. Mod seçimi yoktur; oyun her zaman sonsuz modda başlar.

- **Sonsuz:** Gün sınırsız akar. Yenilgi koşulları: istikrar 0 (devlet çöktü), 7 gün boş hazine (iflas), 7 gün düşük istikrar (halk ayaklanması) — sonunda rekorlar ekranı (gün, hazine, başarım) açılır.
- Eski kayıtlardaki challenge, hikâye, sandbox ve hayatta kalma modları yüklenince sonsuz moda geçer.
- 30/60/100/150/200. gün dönüm noktaları ödül verir; gün ilerledikçe rakip AI hızı ve olay şiddeti artar.

## Ekran düzeni (0.6.0)

- **Üst çubuk (tek, sabit):** ülke, gün, duraklat ve hız, hazine, yıllık enflasyon (yanında 1 $'ın yerel para karşılığı), gıda ve bilim; kaynakların yanında günlük değişim. Kaydet, yükle, yeni oyun, profil, dışa/içe aktar, kayıt kodu, dil, tema ve ses tek **Menü** düğmesinde toplanır. Ülke düğmesine basınca harita ülkene odaklanır; altında ülkenin kimliği yazar.
- **Sol grup çubuğu:** Harita, Ekonomi, Devlet, Ordu, Diplomasi, Araştırma, Kayıtlar. Harita yalnız kendi grubunda, orta alanın tamamında görünür; diğer gruplar orta alanı iki sütunlu kartlarla doldurur. `Shift+1`…`Shift+7` grupları açar, `ESC` haritaya döner; hiçbir genişlikte boş hücre kalmaz.
- **Sağ sütun:** tek haber kartı; **Ülkem** sekmesi ülkendeki son gelişmeleri, **Dünya** sekmesi dünya gündemini gösterir.
- **Ekonomi:** tek vergi kartı (kalemler ve genel bütçe politikası birlikte; satırlar sabit yükseklikte), merkez bankası, ürün ticareti, piyasalar, yatırımlar, bölgeler, ihracat payı ve tarihçe.
- **Devlet:** istikrar ve ülke kimliği, hizipler (her hizbin ne istediği ve ne verdiği yazılı), yasalar, bekleyen kararlar ve tek bakan sistemi (bakanlıklar; atama ilgili hizbi biraz memnun eder).
- **Ordu:** ordu ve savaş cephesi (savaş şeridi yalnız bu grupta görünür). **Diplomasi:** ülke kartları (rakip kişiliği simgesiyle). **Araştırma:** araştırma ağacı. **Kayıtlar:** kronik, başarımlar, uyarılar.

## Ülke paraları

- Her ülke kendi parasıyla oynar: Türkiye **₺**, ABD **$**, Almanya **€**, Japonya **¥**, Hindistan **₹**, Brezilya **R$**.
- Oyun içi değer her ülkede aynıdır; yalnız gösterim değişir. Tutarlar **piyasa kuruyla** yerel paraya çevrilir (1 oyun birimi = 1.000 $): ₺15.000 yaklaşık 300 $ eder. Değer eşit olduğu için parası "değerli" olan ülke daha güçlü başlamaz.
- **Başlangıç hazinesi** her ülkede **500 milyon $ değerindedir**: ABD'de $500 milyon, Türkiye'de ₺25,6 milyar, Almanya'da €465 milyon, Japonya'da ¥80,9 milyar. Bu, 3-4 tipik yatırım (ör. Türkiye'de ₺6,1 milyarlık sanayi bölgesi) eder. Para ölçeği silah pazarıyla aynıdır (1 oyun birimi = 500 bin $): Leopard 2A8'in oyundaki fiyatı gerçek fiyatına (~33 milyon $) denk gelir. Hazine devletin elindeki nakittir; ülke kartındaki yıllık devlet bütçesi ve GSYİH gerçek ekonomi verisidir ve hazineden çok büyüktür.
- Başlangıç verisi (sabit): **ECB referans kurları, 14 Aralık 2026** (örn. 1 $ ≈ 51,23 ₺). Oyunda yerel fiyat düzeyi her ülkenin enflasyonuyla, kur da yavaşça kayar; oynanıştaki değer eşit kalır.

## Ekonomi çekirdeği (0.7.0, 1. aşama)

Yol haritasının ilk aşaması. Tüm aşamalar: [NOVA yol haritası](https://claude.ai/artifact/UQrxq7AqYqWuSpLn5B5k3W).

- **Enerji kaldırıldı:** enerji kaynağı, üretimi, yatırımların enerji bedeli, enerji ihracatı, enerji yardımı ve enerji uyarısı oyundan çıktı. Eski "Enerji santrali" yatırımı **Savunma sanayii** oldu ve askerî gücü artırır. Akın ve savaş ilanının eski enerji bedeli paraya eklendi (akın 175, savaş ilanı 290 birim). Üç enerji araştırması (akıllı şebeke, yenilenebilir, nükleer) artık sanayi gelirini %6 / %8 / %10 artırır. Eski kayıtlar yüklenince enerji stoğu atılır, araştırılmış enerji konuları yeni gelir çarpanına çevrilir.
- **Merkez bankası:** hazineye giren ve çıkan her birim kaynağına göre deftere yazılır ve **bugün** ile **son 30 gün** olarak gösterilir. Gelir: KDV, gelir, kurumlar, ÖTV, gümrük, emlak, ithalat ve ihracat vergileri, trafik ve vergi cezaları, yasalar, gıda ve ürün ihracatı, para basımı. Gider: ordu bakımı, savaş, yatırım, araştırma, ürün ithalatı, enflasyon kaybı, afet, olaylar. Deftere yazılmayan her değişiklik "Diğer" satırına düşer, böylece toplam her zaman hazinedeki gerçek değişime eşittir.
- **Para basma:** 50 / 100 / 250 / 500 birim basılabilir. Para hazineye hemen girer; karşılığında yıllık enflasyon basılan miktarın para tabanına oranıyla yükselir, ülke parası diğer paralara göre aynı oranda değer kaybeder (kur), vergi gelirinin gerçek değeri erir, ithalat pahalılaşır ve basım enflasyonu yüksek kaldıkça istikrar düşer. Basmayı bırakınca basım enflasyonu yaklaşık 34 günde yarıya iner.
- **Altın ve döviz rezervi:** merkez bankası altın, dolar ve euro alıp satabilir (%1 alış-satış farkı). Rezerv para basımının kura etkisini en çok yarıya kadar yumuşatır.
- **Piyasalar:** altın, gümüş, dolar endeksi ve euro/dolar her gün oynar. Bir ülke saldırınca, savaş ilan edilince, kriz ya da afet olunca altın ve dolar yükselir; savaşta Avrupa ülkesi varsa euro ayrıca düşer, barış fiyatları yatıştırır. Dünyada ortalama 60 günde bir bölgesel çatışma çıkar ve haberlere düşer. Başlangıç: altın 3.694,52 $/ons ve gümüş 43,42 $/ons (meltvalue.com, 17 Aralık 2026), euro/dolar ECB 14 Aralık 2026.
- **Ürün ticareti:** buğday, ayçiçek yağı, ham petrol ve pirinç. Her ülke bu ürünleri üretir ve tüketir; üretimin tüketime oranı gerçek veriden alınır (buğday ve pirinç: USDA FAS, Grain: World Markets and Trade, Aralık 2026; ham petrol: ABD Enerji Bilgi İdaresi; ayçiçek yağı: USDA FAS, Oilseeds: World Markets and Trade, Kasım 2026). Miktarlar oyun ölçeğinde "parti" cinsindendir. Satıcı ülkenin yapay zekâsı ne kadar satacağına kendi stoğuna, ihtiyacına, seninle ilişkisine, aranızda savaş olup olmadığına ve kişiliğine bakarak karar verir; kimse satmazsa dünya piyasası %15 pahalıya satar. Otomatik ithalat/ihracat ürün başına açılıp kapatılır (varsayılan açık); stok biterse kıtlık sürdükçe istikrar düşer. Petrol fiyatı dünya ekonomisindeki petrol fiyatını izler; savaş ve çatışma tahıl ve yağ fiyatlarını yükseltir.

## Mevsimler ve coğrafya (0.8.0, 2. aşama)

- **Takvim:** oyun 1 Ocak'ta başlar. Yıl 365 gün, dört mevsim, her mevsim 3 ay (kış aralık-şubat, ilkbahar mart-mayıs, yaz haziran-ağustos, sonbahar eylül-kasım). Brezilya gibi güney yarımküre ülkelerinde mevsim adları terstir. Üst çubukta günün yanında tarih, sağ sütunda mevsim kartı görünür.
- **Rüzgar ve yağış:** her gün bir rüzgar eser (birkaç gün sürer) ve yağış olur ya da olmaz. Türkiye'de Meteoroloji Genel Müdürlüğü sözlüğündeki sekiz yön rüzgarı: yıldız (K), poyraz (KD), gündoğusu (D), keşişleme (GD), kıble (G), lodos (GB), günbatısı (B), karayel (KB); yazın güneyde samyeli. Diğer ülkelerde bilinen yerel rüzgarlar: ABD'de Santa Ana ve Chinook, Almanya'da föhn, Brezilya'da minuano, Hindistan'da musonlar ve loo, Japonya'da kış musonu ve yamase. Rüzgar olay ihtimalini değiştirir: lodos sel ve fırtınayı, poyraz ve keşişleme yazın yangını, samyeli sıcak dalgasını artırır.
- **Mevsim olayları:** orman yangını, sıcak dalgası, kuraklık, yoğun kar (köy yolları kapanır, büyüklerinde okullar tatil), çığ, sel, zirai don, fırtına (Türkiye'de lodos fırtınası, ABD'de kasırga, Japonya'da tayfun, Hindistan'da siklon) ve ABD'de hortum. Her olayın ayları ve yerleri ülkeye göre ayrıdır; yerler gerçek il ve eyaletlerdir, ağırlıklıdır. Yağışsız günler uzadıkça yangın, yağmur ve lodos varken sel ihtimali artar. Büyüklük (yanan hektar, ölçülen sıcaklık, kapanan yol, su basan ev, ürün kaybı) ve bedel her seferinde değişir; aynı tür bir süre, aynı il 20 gün tekrar çıkmaz. Oyunun ilk 10 gününde mevsim olayı çıkmaz, 40. güne kadar yarı sıklıktadır (oyun kışın başladığı için). Kuraklık ve don gıdayı ve buğday stoğunu düşürür.
- **Türkiye verisi:** orman yangınlarının %41'i ve yanan alanın %81'i temmuz-ağustosta, büyük yangınlar en çok Muğla, Antalya, İzmir, Kahramanmaraş, Adana ve Mersin'de (MGM makalesi, OGM 2005–2022); 2009–2018'de en çok yangın Hatay, İzmir, Antalya'da (OGM, bianet). En yüksek sıcaklık 50,5 °C, Silopi, 25 Temmuz 2025 (MGM ölçümü, NTV). Sel en çok Samsun, Trabzon, Afyonkarahisar, Zonguldak, Aksaray; çığ Kahramanmaraş, Tunceli, Artvin, Erzurum, Van, Hakkâri (AFAD 2019 doğa kaynaklı olay istatistikleri). Diğer ülkelerin ay ve bölgeleri bilinen iklim takvimine göre yaklaşıktır; yağışlı gün oranları oyun için yaklaşıktır.
- **Büyük afetler:** afet türü ülkenin coğrafyasına ve mevsimine uyar (Türkiye'de yanardağ yok, yazın çığ yok, Almanya'da deprem yok); yerel afetler gerçek bir ilde olur. Dünyadaki afetlerde artık ülke adı ve başkenti yazar.
- **Mevsime bağlı rastgele olaylar:** "Kuraklık tehdidi" yalnız yaz ve sonbaharda, "Doğal afet" fırtınası yazın çıkmaz.

## Madenler ve sondaj (0.9.0, 3. aşama)

- **Maden yatakları:** her oynanabilir ülkenin gerçek yatakları il ya da eyalet düzeyinde haritada küçük noktalarla görünür (sarı: işletmede). Harita grubunda haritanın altındaki **Maden yatakları** panelinde her yatağın yeri, madeni, rezervi ve durumu yazar. Türkiye'de bor (Eskişehir Kırka, Kütahya Emet, Balıkesir Bigadiç, Bursa Kestelek), krom (Elazığ Guleman, Muğla, Adana Kozan), demir (Sivas Divriği, Malatya Hekimhan, Kayseri Yahyalı), altın (Erzincan İliç, Uşak Kışladağ, İzmir Bergama, Gümüşhane Mastra), gümüş (Kütahya Gümüşköy), bakır (Artvin Murgul, Kastamonu Küre, Rize Çayeli), lityum (Eskişehir Kırka), kömür (Afşin-Elbistan, Soma, Zonguldak), petrol (Batman, Şırnak Gabar, Adıyaman) ve doğalgaz (Sakarya sahası).
- **Rezervler:** USGS Mineral Commodity Summaries 2026 ülke rezervleri, ülke içindeki yataklara yaklaşık paylarla bölündü (Türkiye bor 950 milyon t, krom cevheri 27 milyon t, demir cevheri 150 milyon t; ABD altın 3.000 t, lityum 4,4 milyon t; Brezilya altın 2.500 t, demir cevheri 34 milyar t; Hindistan krom cevheri 79 milyon t, gümüş 8.000 t). USGS'nin ülkeyi ayrı vermediği madenlerde (ör. Türkiye altını, kömür, petrol) rezerv "—" görünür; yerler bilinen işletme ve havzalardır.
- **Sondaj:** keşif (150 birim, 6 gün), derin (300, 9 gün, +%10) ve ileri teknoloji (600, 12 gün, +%20). Aynı anda bir sondaj yapılır. İlk sondajda da maden çıkabilir: ihtimal %35'ten başlar, her başarısız sondajda %15 artar (en çok %90), maden bulununca %35'e döner. Bedel defterde "Sondaj" giderine yazılır.
- **Üretim:** bulunan maden her gün gelir verir (defterde "Maden geliri"); büyük yatak daha çok üretir, altın ve gümüşün geliri piyasa fiyatıyla değişir. Petrol yatağı her gün ham petrol stoğuna ekler (ürün ticareti). Rezerv biter (yatağın büyüklüğüne göre 180–540 gün).
- **Maden olayları:** grev (üretim 5 gün durur), kaza (can kaybı, üretim 7 gün durur; kömürde 3 kat sık) ve yeni damar (rezerv %25 büyür), o madenin bulunduğu yerde çıkar.
- **Yapay zekâ ülkeleri de sondaj yapar:** her rakip kendi yataklarında, kişiliğine göre (teknoloji odaklı daha sık, saldırgan daha seyrek) ve hazinesinin yarısını aşmayacak bir kademeyle sondaj başlatır; ihtimal kuralları oyuncununkiyle aynıdır. Bulduğu maden hazinesine gelir yazar ve "Dünya" haber sekmesine düşer. **Rekabet:** dünyada aynı madenden açık her ek işletme o madenin gelirini %3 düşürür (en çok %30).

## Savaş ve ordu (0.10.0, 4. aşama)

- **Silah pazarı (Ordu grubu, "Silah ve paralı asker" paneli):** gerçek modeller gerçek sözleşme fiyatlarıyla listelenir; oyun fiyatı bu fiyattan ölçekle türetilir (1 milyon $ = 2 birim). Tank: Leopard 2A8 (~33 milyon $; Çekya 2025, 44 tank 1,34 milyar €, destek dahil) ve K2 Black Panther (~36 milyon $; Polonya 2025, 180 tank 6,5 milyar $). Zırhlı araç: Boxer 8x8 (~5,6 milyon $; Birleşik Krallık, 500'ü aşkın araç 2,6 milyar €). Savaş uçağı: F-16 Block 70 (~64 milyon $; Bulgaristan, 8 uçak 512 milyon $) ve F-35A (92 milyon $, Lot 18–19). SİHA: Bayraktar TB2 (~16,7 milyon $; Romanya, 18 SİHA ~300 milyon $, destek dahil). Paketler halinde alınır (10 tank, 12 araç, 4 uçak, 6 SİHA). Ülkenin kendi ürettiği model %15 ucuzdur; Türkiye F-35 alamaz (2019'da programdan çıkarıldı); üretici ülkeyle savaşta ya da onun yaptırımı altındayken o ülkenin silahı alınamaz.
- **Teçhizat savaşta sayılır:** her birimin asker eşdeğeri gücü var (Leopard 220, K2 230, Boxer 45, F-16 520, F-35 800, TB2 110); cepheye sürülen pay savaş gücüne eklenir, savaşta alınan silah cepheye gider. Teçhizat savaşta kayıp oranıyla aşınır; savaş bitince eriyen pay envanterden düşer. Her birim her gün fiyatının binde 0,8'i kadar bakım gideri yazar (defterde "Ordu").
- **Paralı asker:** bölük (500), tabur (2.000) ya da tugay (5.000) kiralanır; hemen gelir, savaşta %25 daha etkilidir. Peşin bedel 1.000 kişi için 110 birim (düzenli asker 500), ama günlük ücret 1.000 kişi için 5,5 birim (düzenli askerin yaklaşık 25 katı). Ücret iki gün ödenmezse yarısı, moral %35'in altına düşerse her gün bir kısmı kaçar.
- **Savaşın ekonomiye etkisi:** savaş sürerken yıllık enflasyona 3 puan (savaş uzadıkça 6 puana kadar) eklenir ve kur ayrıca zayıflar; ihracat geliri %20 düşer. Piyasalarda altın ve gümüş yükselir, dolar güçlenir, Avrupa ülkesi savaştaysa euro zayıflar.
- **Diğer ülkeler:** ilişkisi kötü ülkelerde sana karşı gösteri olur; ilişkisi çok kötü ya da seninle savaştaki ülkeler sabotaj yapar (hazineye zarar ya da bir madenin 5 gün durması; karşı istihbarat önleyebilir); saldırgan ve düşman bir ülke sınıra saldırabilir (asker kaybı, istikrar düşer, altın yükselir). Saldırı savaşı açarsan dünyada savaş karşıtı gösteriler olur. Rakipler de silah alır; hepsi "Dünya" haberlerine düşer.
- **Olay zincirleri:** saldırı savaşı 15 günü geçerse bazı ülkeler yaptırım uygular (45 gün ticaret kesilir, ihracat geliri ayrıca %15 düşer, enflasyon 2 puan artar, o ülkelerin silahı alınamaz; saldırı sürdükçe uzar). Savaş 20 günü geçince savaş yorgunluğu protestoları istikrarı ve ordu moralini düşürür. Cephe 30 günde tıkanırsa karşı taraf barış görüşmesi önerir. Barıştan sonra esirler değiştirilir (istikrar ve moral artar).

## Toplum (0.11.0, 5. aşama)

- **Nüfus yapısı (Devlet grubu, "Toplum ve nüfus" paneli):** her ülke gerçek ortanca yaşı ve doğurganlığıyla başlar. Ortanca yaş BM Dünya Nüfus Beklentileri 2024'ten (2026 tahmini): Türkiye 34,9, ABD 39,7, Almanya 46,8, Brezilya 36,2, Hindistan 30,2, Japonya 51,1. Kadın başına çocuk: Türkiye 1,48 (TÜİK 2024), Japonya 1,15, Almanya 1,35, ABD ~1,6 (2024), Brezilya ~1,6, Hindistan ~2,0. Panelde ortanca yaş, doğurganlık, yaşam süresi, genç ve yaşlı nüfus payı, işsizlik ve refah yazar.
- **Refah ve yaşlanma:** refah (istikrar, gıda, enflasyon, işsizlik) iyiyse doğurganlık ve yaşam süresi yavaşça artar, kötüyse düşer; savaş ikisini de düşürür. Doğurganlık 2,1'in altındaysa nüfus yaşlanır, yaşlı nüfus payı arttıkça her gün sosyal güvenlik gideri yazar (defterde "Sosyal güvenlik").
- **Nüfus, ordu ve emeklilik:** genç nüfus payı asker havuzunu belirler: kara kuvvetinin asker alım tavanı başta gerçek ordunun %130'u, genç payı başlangıca göre arttıkça en çok %163'e çıkar, azaldıkça en az ~%110'a iner (hava ve deniz yarı etkilenir). Yaşlı payının başlangıcı aşan her puanı gelirin %1,5'i kadar emeklilik gideri yazar (en çok %10). Teşviklerle artan doğurganlık genç payını büyütür, yaşlı payını küçültür; Toplum panelinde "Asker tavanı" ve "Emeklilik payı" satırları ile teşvik önerisindeki "Zamanla" satırı bu etkiyi gösterir.
- **Teşvikler onaya gelir:** doğurganlık 1,9'un altındaysa Çalışma Bakanlığı en çok 30 günde bir teşvik önerir: doğum yardımı (örnek: Türkiye 2025, ilk çocuğa 5.000 TL, ikinciye ayda 1.500 TL, üçüncüye ayda 5.000 TL), çocuk parası (örnek: Almanya Kindergeld, ayda 255 €) ya da kreş desteği. Öneri bildirim olarak gelir, pencere açılmaz; Toplum panelinde 20 gün içinde onaylar ya da reddedersin. Onaylanan teşvik peşin ve günlük bedel ister (defterde "Doğum teşvikleri") ve doğurganlığı artırır; istediğinde kaldırabilirsin.
- **Ülkeler arası yardım:** afet bir rakip ülkeyi vurduğunda ya da bir ülkede gıda sıkıntısı olduğunda senden yardım ister; yardım edersen ilişki 8–10 puan artar, reddedersen 3 puan, cevapsız bırakırsan 1 puan düşer. Gıda stoğun azaldığında ya da yerel afetten sonra sen de yardım isteyebilirsin (20 günde bir); ilişkisi iyi ülkeler yardım gönderir.
- **Mutluluğun yayılması:** ticaret yaptığın ülkelerin istikrarı ihracat gelirini %92 ile %108 arasında etkiler; senin istikrarın da onların istikrarına yansır.
- **İşsizlik ve grev:** işsizlik yüksekse (en az %8 ve ülkenin olağan düzeyinin 1,5 puan üstü) genel grev çıkabilir: üretim kaybı ve istikrar düşüşü.

## Danışman kartları (0.12.0)

- **Kabine toplantısı:** ülkede büyük bir sorun belirince kabine toplanır ve Devlet grubundaki danışman panelinde bir kart açılır: savaş 10 günü geçti, yıllık enflasyon %25'in üstünde, istikrar 40'ın altında, gıda 100'ün altında, hazine 300 birimin altında, işsizlik olağanın 1 puan üstünde ya da hazine 3.000 birimi aştı (büyük yatırım fırsatı). Her kartta üç bakanlık farklı bir çözüm önerir; atanmış bakan varsa öneriyi o getirir. Önerisi seçilen bakanın sadakati 3 artar, seçilmeyenlerinki 2 düşer.
- **Seçenekler:** her seçeneğin etkisi kartta yazar. Bazıları anlıktır (bütçe, istikrar, gıda, bilim, sanayi, işsizlik, yaşam süresi, kara kuvvetleri, düşmanla ilişki), bazıları zamana yayılır: enflasyon önlemi 60 gün, tarım desteği 30 gün sürer; dış borç ya da savaş bonosu bugün para getirir, 150–200 günde 1,2–1,25 katı taksitle geri ödenir (defterde "Kabine kararları" ve "Borç taksiti").
- **Zamanlama:** kart bildirimle gelir, pencere açmaz ve 15 gün bekler; karar verilmezse düşer. İki kart arasında en az 25 gün olur, aynı konu 60 gün içinde tekrar gelmez.

## Yıl sonu karnesi (0.13.0)

- **Karne:** her takvim yılının sonunda (oyun 1 Ocak'ta başlar, yıl 365 gün) ülkenin yılı özetlenir ve Kayıtlar grubundaki "Ulusal karnesi" panelinin başında görünür. Alanlar: büyüme (GSYİH değişimi), yıllık ortalama enflasyon, mutluluk (ortalama istikrar), nüfus (doğurganlık ve ortanca yaş değişimi) ve hazine. Ayrıca savaşta geçen gün, yerel afet ve açılan maden sayısı yazar.
- **Notlar:** her alan okul karnesi gibi 1–5 arası not alır (5 pekiyi, 4 iyi, 3 orta, 2 geçer, 1 geçmez); genel not ortalamadır. Eşikler: büyüme %4 / 2,5 / 1 / 0; enflasyon %3 / 6 / 12 / 25 (düşük iyi); mutluluk 75 / 60 / 45 / 30; doğurganlık değişimi +0,05 / +0,01 / −0,01 / −0,05.
- **Yıl içinde:** ilk yıl bitene kadar panelde "şimdiye kadar" karnesi görünür; sonra son karne ve süren yılın genel notu. Yıl bitince bildirim gelir; son 10 karne kayıtta tutulur.

## Telefonda ülke kartı (0.14.0)

- **Yerleşim:** dar ekranda (700 px ve altı) bir ülkeye dokununca açılan bilgi kartı haritanın üstüne değil, haritanın hemen altına yerleşir; harita ve seçilen ülke açık kalır. Kart üç sütunlu gösterilir, ✕ ile kapanır. Ekran genişleyince kart yeniden haritanın sağ üst köşesine döner.

## Oyuncunun sabotajı (0.15.0)

- **Nasıl:** Diplomasi grubunda her rakip ülkenin kartında "🧨 Sabotaj" düğmesi vardır. Operasyon ¤250 tutar, 4 gün hazırlanır ve sonucu gün sonunda haber akışına düşer. Aynı ülkeye 30 günde bir, aynı anda en çok 2 operasyon yapılabilir. Düğmenin açıklamasında o anki başarı ve yakalanma ihtimali yazar.
- **İhtimaller:** başarı %50, yakalanma %35 ile başlar. Teknoloji başarıyı artırır, yakalanmayı azaltır; rakip teknolojide öndeyse iş zorlaşır. Son 30 günde o ülkeden casus raporu varsa başarı +10 puan, yakalanma −5 puan; savaş hâlinde başarı +10 puan. Saldırgan kişilikli rakipte yakalanma +5 puandır. Başarı %25–85, yakalanma %10–60 arasında kalır.
- **Hasar:** başarılı operasyon rakibin hazinesinin %12'sini götürür (en az ¤30, en çok ¤400). Ayrıca açık bir madeni varsa o maden 10 gün durur; yoksa bir fabrikası, o da yoksa savunma sanayisinden bir tesisi kaybeder.
- **Sonuçlar:** yakalanan ekip hedefle ilişkiyi 25, diğer ülkelerle 4 düşürür ve istikrarı 2 azaltır. Yakalanmayan başarılı operasyon şüphe uyandırır (−3), başarısız ama fark edilmeyen operasyon −5 ilişkiye mal olur. Düşük ilişki rakibin misilleme eylemlerini (protesto, sabotaj, sınır saldırısı) sıklaştırır.

## Oyuncu gözüyle düzeltmeler (0.20.0)

- **Olay başlıkları:** olay penceresi kendi başlığını gösterir (eskiden yeni gün başlarken "Yeni bir gelişme" yazısı başlığın üstüne yazılıyordu).
- **Devlet sekmesi sayısı:** bakan önerileri aynı anda en çok 3 tanedir ve 20 gün içinde karar verilmezse düşer (eskiden 30'a kadar birikiyor, sayı bütün yıl "9+" kalıyordu). Başka ülkelerin yardım istekleri de sayılır. "Bekleyen kararlar" paneli, sekmede başka neyin beklediğini (bakan önerisi, kabine kartı, teşvik, yardım isteği) yazar.
- **Dış ilişkiler:** "Gergin" ilişki kendiliğinden kötüleşmez. Bir ülkeyle ilişki bir seviye düşünce bildirim ve kronik kaydı gelir; iyileşme de kroniğe yazılır.
- **Mega projeler:** bedel başlarken hazineye göre belirlenir (projeye göre hazinenin %20–90'ı, en az taban bedel) ve aynı anda 2 proje yürür. Ulusal hedef ödülü hazinenin %5'i ve bilimin %20'sidir (en az 1.500 birim + 40 bilim). Tutulan hedefin yerine yılda en çok 3 yeni hedef gelir; bakan atama artık hedef değildir.
- **Kabine kartları:** 5 yeni konu (ihracat fırsatı, beyin göçü, komşuyla gerginlik, nüfus yaşlanıyor, şehirler büyüyor). Krizler önce gelir; geri kalan konulardan en uzun süredir gelmeyen seçilir.
- **Ülke kartı:** kendi ülkende enflasyon üst çubuktakiyle aynıdır, günlük gelir/gider hazinenin son 30 günlük ortalamasıdır, teknoloji oyundaki seviyeyi gösterir (GSYİH dünya simülasyonundan gelmeye devam eder).
- **Diplomasi:** her satırda 6 düğme görünür (Ticaret, Pakt, İttifak, Yardım, Büyükelçi, Normalizasyon); din görevlisi, ambargo, casus, sabotaj ve savaş "Diğer" altındadır.
- Enerji bakanlığı "Madencilik ve Tabii Kaynaklar" adını aldı; afet raporunda artık "Enerji Politikaları" çıkmaz.

## Ulusal hedefler ve mega projeler (0.19.0)

- Devlet sekmesindeki **Ulusal hedefler** paneli her yıl başında 3 hedef seçer (bakan ata, maden aç, enflasyonu düşür, bu yıl 10 yatırım, 2 araştırma, hazineyi büyüt, istikrar 90, mega proje bitir). Tutulan her hedef 1.500 birim hazine ve 40 bilim verir; üçü de tutulursa istikrar +5. Tutulmayan hedefler yıl sonunda düşer.
- **Mega projeler** (aynı panel): Hızlı tren ağı, Şehir hastaneleri ağı, Mega liman ve kanal, Olimpiyat ev sahipliği, Uzay programı. Bedel inşa süresine bölünür ve her gün hazineden ödenir; hazine yetmezse inşaat durur. Aynı anda tek mega proje yapılır, her biri bir kez.
- Öğretici her sekmenin en üstünde durur; her adımda ilgili sekmeye götüren düğme vardır, süresi 30 gündür.

## Rakip temposu ve sayfa boyutu (0.18.0)

- **Rakip yatırım temposu:** rakip ilk 20 tesisine kadar eskisi gibi 2–3 günde bir karar verir; sonra her 10 tesis karar aralığını bir taban aralık daha uzatır (60 tesiste 5 katı). 3 yıllık testte en sanayileşmiş rakip 320 yerine 73 sanayiye ulaştı; oyuncunun zorluğu değişmedi.
- **Kronik ve gizli listeler:** Kayıtlar'daki kronik en son 20 kaydı gösterir, düğmeyle 20'şer eskisi açılır (tür ve gün süzgeci tüm kayıtlarda arar). Kronik, başarımlar, bakanlıklar ve yasalar yalnız kendi grupları açıkken çizilir. Uzun oyunda Kayıtlar açıldıktan sonra sayfa 3.800 öğeye çıkıyordu; artık her sekmede 2.100'ün altında.

## Oyun testi düzeltmeleri (0.17.0)

- **Ordu bakımı ülkeye göre ölçeklenir:** gerçek ordu büyüklüğü bakıma doğrudan yansıyınca ABD (≈215/gün) ve Hindistan (≈237/gün) 59–72'lik başlangıç geliriyle ilk iki haftada iflas ediyordu. Başlangıç bakımı Türkiye ölçeğine (≈7/gün) çekilir ve 4–12/gün bandında kalır; sonradan alınan asker ve donanım da aynı ölçekle ödenir.
- **Krizler tesisleri kesmez:** deprem, salgın ve ekonomik kriz eskiden tesis sayısını en çok 6'ya indiriyordu (20 sanayiden 6'ya). Artık yalnız bir tesis yıkar.
- **Rakip hazinesi:** rakipler de oyuncu gibi artan tesis fiyatı öder; günlük gelirlerinin 120 katını aşan para kamu harcamasına gider. 3 yıllık testte rakip hazinesi 2,4 milyondan oyuncunun hazinesiyle aynı düzeye (≈0,3–0,5 milyon) indi.
- **Olaylar:** 16 yeni olay (toplam 48; kar fırtınası, sel, hasat bayramı, ekmek protestosu, petrol sızıntısı gibi). Aynı olay son 12 olay içinde tekrar etmez (eskiden 3).
- **Telefon ve tablet:** tek sütunda Yatırımlar kartı Ekonomi grubunun en üstündedir. Değişmeyen durum haberi ("Toplumsal uyum 50/100 …") son haberlerde aynısıyla varsa tekrar yazılmaz.

## Oyun testi düzeltmeleri (0.16.0)

- **Kırmızı uyarı:** üst çubukta, oyunu bitirebilecek bir durum varsa kalan gün yazar: çözülmeyen isyan (7. günde ordu bastırır), boş hazine (7 gün sonra iflas), 20'nin altındaki istikrar (7 gün sonra ayaklanma) ve 15'in altına inen istikrar (sıfırda çöküş). Tıklanınca isyan çözüm penceresi ya da Devlet grubu açılır. İsyan kutusu Devlet grubundadır.
- **Bilim ve teknoloji:** teknolojinin günlük bilime katkısı ilk 10 seviyeden sonra logaritmiktir; her teknoloji seviyesi 100 + mevcut seviye kadar bilim ister (rakipler için de). Araştırma ağacında alınabilecek konu kaldıkça 200 bilim yedekte tutulur, fazlası teknolojiye döner.
- **Denge:** oyuncu temposu 1 + 1,4 × gün / (gün + 300) (eskiden 1 + gün/300); aynı türden ayakta olan her tesis ilk 10'dan sonra yatırım fiyatını %3 artırır; sanayi arttıkça gıda talebi kareköküyle büyür; rakibin ordusu oyuncununkini aştıkça sabotaj ve sınır saldırısı olasılığı en çok 3 katına çıkar.
- **Başlangıç ilişkileri** ülke çiftine göredir (ör. ABD–Japonya 65, ABD–Almanya 60, Türkiye–Hindistan 25); değerler ittifak ve ticaret bağlarına göre seçilmiş oyun varsayımlarıdır, ölçüm değildir. Enflasyon her ülkede %3'e değil, başlangıç değerinin %40'ına (en az %3) doğru yavaşça kayar.
- **Nüfus** yıllık artış hızıyla değişir (yaklaşık: Türkiye %0,3, ABD %0,5, Almanya %0, Brezilya %0,4, Hindistan %0,9, Japonya −%0,4; 2024 civarı, yuvarlanmış).

## Veri kaynakları (0.15.0 güncellemesi)

- **Ürünler (üretim / tüketim oranı):** Brezilya buğdayı 5,26 / 13,2 milyon ton (Conab, Kasım 2026); Japonya buğdayı %16 ve bitkisel yağlar %4 kendine yeterlik (MAFF, 2024 mali yılı); ABD ayçiçek yağı 189 / 315 bin ton (National Sunflower Association, 2025/26); Türkiye pirinci 580 / 790 bin ton (USDA FAS Ankara, Temmuz 2026); Hindistan ayçiçek yağı 36 / 2.226 bin ton (USDA FAS Yeni Delhi, Şubat 2026, 2025/26). Brezilya ayçiçek yağı için güvenilir bir rakam bulunamadı; bu oran tahmindir.
- **Sıcak dalgası:** en yüksek sıcaklıklar ABD 56,7 °C Death Valley, Kaliforniya (WMO); Almanya 41,8 °C Möckern-Drewitz, Saksonya-Anhalt, Haziran 2026 (DWD); Brezilya 44,8 °C Araçuaí, Minas Gerais, Kasım 2023 (INMET); Hindistan 51 °C Phalodi, Rajasthan (IMD); Japonya 41,8 °C Isesaki, Gunma, Ağustos 2025 (JMA). Sıcak dalgalarının çıktığı bölgeler bu kayıtlara göre ağırlıklandırıldı.
- **Tahmin kalanlar:** diğer afet türlerinin ülke bazında il/eyalet ağırlıkları ve aylık yağışlı gün oranları tek bir resmî tablodan alınamadı; mevsim takvimleri NOAA, IMD, INPE ve JMA'nın verdiği dönemlere uyar, ağırlıklar oyun içi tahmindir.

## Yasalar, ülke kimliği ve bekleyen kararlar

- **Yasalar (Devlet grubu):** asgari ücret, emeklilik yaşı, sağlık sistemi, çalışma süresi ve çevre yasası; her birinin üç seçeneği vardır. Seçilen seçenek bütçeye ve üretime her gün, istikrara 10 günde bir kalıcı etki eder; hizipler değişikliğe tepki verir. Değiştirmek bir bedel ister ve aynı yasa 20 gün içinde yeniden değiştirilemez.
- **Ülke kimliği:** yasalar, bütçe politikası ve yatırımlardan hesaplanan bir etiket ("Refah devleti", "Serbest piyasa ülkesi", "Sanayi devleti", "Bilim ülkesi", "Güvenlik devleti" ya da "Dengeli devlet"). Üst çubukta ülke adının altında ve Devlet grubunda kısa açıklamasıyla görünür; ayrıca bonus vermez.
- **Bekleyen kararlar:** kayıtlı oyuna döndüğünde ülkenin o anki durumundan (istikrar, hizipler, gıda, hazine, bilim, ticaret, bütçe) en çok 3 karar kartı hazırlanır ve bir kez öne çıkan pencerede gösterilir. Sen yokken zaman akmaz; kartlar Devlet grubunda karar verene kadar bekler.

## Yeni özellikler (0.5.0 özeti —20 faz paketi)

- **Kronik paneli + bildirimler:** olay/kriz/savaş günlüğü, filtreler, susturulabilir uyarılar.
- **Casusluk, hizipler, ticaret rotaları, krizler:** istihbarat şeridi,4 bakanlı hizip sistemi, gelir rotaları, dönemsel kriz mekaniği.
- **Tema/paletler (6 ülke), öğretici paneli,25 başarım (kategori/gizli maskeli), rekor profili, başlangıç senaryoları (kriz/zengin).** (Dashboard, challenge, hikâye modu ve liderlik tablosu 0.6.0'da kaldırıldı.)
- **Çift dilli içerik (TR+EN):** olay, başarım, danışman, araştırma ve proje metinleri; sonuç ekranı/durum çubuğu dahil arayüz i18n.
- **Telemetri:** yerel hata günlüğü (varsayılan kapalı, ağ yok) + profil üzerinden dışa aktarma.
- **PWA:** net önbellek stratejisi, "yeni sürüm hazır" bildirimi, çevrimdışı açılış testi.
- **Mod:** yalnız sonsuz (0.6.0'dan beri zafer koşullu modlar, 0.23.0'dan beri sandbox ve hayatta kalma yok).
- **Kayıt:** v3 şema + imza; v1/v2 sorunsuz göç (kronik dahil); `tests/e2e/gorsel.js` görsel regresyon.
- **Denetim turu (0.5.0):** klavye kısayolu `3` hatası, kapatırken son dakika kaydı, CSP `style-src 'self'`, CI lint kapısı ve Electron'da asenkron IPC korunur.

Ayrıntılı sürüm notları: [`CHANGELOG.md`](CHANGELOG.md).

## Oynanış

- Altı başlangıç ülkesi arasından seçim yap.
- Kolay, normal veya zor rakip seviyesini belirle.
- Oyun zamanı gerçek zamanlı akar; üst çubuktan duraklatabilir ve hızı değiştirebilirsin (1× = günde 1 dakika, 2× = günde 30 saniye).
- **Menü → Kaydet / Yükle** ile ilerlemeni aynı tarayıcı ve cihazda sakla.
- **Klavye kısayolları:** `Boşluk` duraklat/devam, `1`/`2` hız (yalnız 1× ve 2× vardır), `+`/`−` hızı değiştir, `S` kaydet, `L` yükle. `3` tuşu hız seçmez.
- **Panel grupları:** soldaki dikey simge çubuğunda yedi grup vardır — `Shift+1`…`Shift+7` ile harita, ekonomi, devlet, ordu, diplomasi, araştırma ve kayıtlar. `ESC` haritaya döner (ayrıntı: "Ekran düzeni").
- Kaynak tarihçesini takip et, başarımları aç ve danışman önerilerini uygula.
- Hazine, gıda ve bilim her oyun gününde değişir.
- Sanayi, savunma sanayii, tarım ve araştırma yatırımlarını başkent, kuzey veya güney bölgesine yerleştir.
- Araştırma ağacında teknolojilerin kilidini aç; ön koşulları ve kaynak maliyetlerini gözet.
- Rastgele ulusal gelişmelerde karar vererek kaynaklarını ve istikrarını yönet.
- Rakip ülkelerle ticaret, saldırmazlık paktı ve bilim ittifakı kur.
- Bilgisayar rakipleri kaynaklarına göre yatırım yapar ve zorluk seviyesine göre farklı hızda gelişir.
- **Menü:** dosya olarak indir/yükle (`Dışa aktar` / `İçe aktar`) ve **kayıt kodu** ile taşıma (`Kayıt kodunu al` → panoya kopyala, `Koddan yükle` → yapıştır). Kayıt yalnız tarayıcının yerel deposunda tutulur; **sunucu tarafı kayıt yoktur**. Kayıt kodu sıkıştırılmış tek satırdır (`NOVA1:` ile başlar; 1. günde ~42 bin, 60. günde ~70 bin karakter — eski JSON kodunun dörtte biri kadar). Eski JSON kodları ve kayıt dosyaları yüklenmeye devam eder. Kod ve dosya imzalı olduğundan aynı tarayıcıda/cihazda geri yüklenir.
- **Araştırma ağacı:**12 konu; basılamayan düğme "Araştır" yazmaz, nedenini (ön koşul adı veya **eksik bilim/hazine sayısını**) düğmede bir kez gösterir; ikinci bir eksik varsa (ör. bilimin yanında hazine) kartta yalnız o yazar. Katmanlar ızgarada dizilir: kartlar masaüstünde en az ~230 px genişlikte kalır, telefonda tek sütuna iner. En ucuz konu ilk gün açılabilir.
- **İçerik:**32 rastgele olay (son3 olay kısa aralıkta tekrar etmez),6 yatırım türü,12 araştırma.
- Hedef senin belirlediğin yoldur: zafer puanı, sıralama ya da rakip yarışı yoktur.

Haritadaki kıta biçimleri ve ülke konumları temsili bir görselleştirmedir; ülke istatistikleri de oynanış dengesi için sadeleştirilmiştir.

## Kayıt bütünlüğü

- Her kayıt ve dışa aktarılan dosya, istemci tarafında üretilen gizli bir anahtarla bağlanan bir sağlama kodu (checksum) ile imzalanır (`src/core/save-integrity.js`); otomatik yuva da aynı imzayı taşır ve yüklemede doğrulanır.
- Bozuk, değiştirilmiş veya imzası eşleşmeyen kayıt reddedilir; arayüz nazikçe uyarır ve varsa otomatik yuvadaki son geçerli kayda düşer.
- Eski kayıtlar (imzasız, `version: 1`) açılışta kabul edilir; `mode` alanı yoksa ya da eski challenge/hikâye modundaysa sonsuz mod olarak açılır ve sonraki kayıtta kendiliğinden imzalanır.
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
