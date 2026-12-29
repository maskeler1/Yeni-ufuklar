# NOVA ajanları

NOVA deposunda iki grup Claude Code ajanı var: oyunu farklı tarzlarda
oynayıp hata ve eksik bulan **oyuncu ajanları** ve tasarım, kod ve test
işini bölüşen **geliştirme ekibi**. Hepsi `docs/NOVA-KURALLARI.md`'deki
değişmez kararlara uyar (sonsuz oyun, zafer ve sıralama yok, seçim yok,
gerçek yerel paralar, yalnız 1× ve 2× hız, harita işleri NOVA Harita'da).

Ajan tanımları `.claude/agents/`, komutlar `.claude/commands/` altında.
Claude Code bu klasörü depoyu açınca kendiliğinden tanır.

## Tek komutla

Claude Code'u depo klasöründe açıp:

| Komut | Ne yapar |
|---|---|
| `/oyun-testi` | Bütün oyuncu ajanlarını aynı anda oynatır, tasarımcı bulguları tek bir A'dan Z'ye listede birleştirir. Koda dokunmaz. |
| `/oyun-testi savaş` | Aynısı, savaşa ağırlık vererek. |
| `/gelistir <istek>` | Tasarımcı aşamaları planlar, kodcu her aşamayı ayrı dalda yazar, testçi denetler, PR açılır. |
| `/gelistir ajan-ciktilari/2026-12-28/tam-inceleme.md 1-5` | Listedeki 1–5. maddeleri düzeltir. |

Çıktılar `ajan-ciktilari/<tarih>/` klasörüne yazılır; bu klasör git'e
girmez.

## Oyuncu ajanları

| Ajan | Adı | Tarzı | En çok baktığı yer |
|---|---|---|---|
| `oyuncu-savasci` | Kartal | Ordusunu büyütür, savaş açar, akın yapar, ağır barış şartı ister | Savaş, koalisyon, ordu, barış |
| `oyuncu-tuccar` | Deniz | Hiç savaş açmaz; ticaret, pakt, ittifak, elçi, yardım | Diplomasi, ticaret anlaşmaları, zirve |
| `oyuncu-ekonomist` | Ekin | En verimli ekonomi, vergi ve yasa ayarı, 10 yıllık oyun | Tavanlar, enflasyon, araştırma, çağlar |
| `oyuncu-kaotik` | Tufan | Rastgele düğmeler, uç değerler, kaydet/yükle, bozuk kayıt | Çökme, NaN, kayıt sistemi |
| `oyuncu-telefon` | Ada | 360 ve 412 px telefon, 1366×768 masaüstü, gerçek tarayıcı | Yerleşim, taşma, dokunma hedefleri |
| `oyuncu-denge` | Mizan | Oynamaz, ölçer: bütün tarzların uzun oyunlarını ve savaşlarını sayılarla izler | Kazanma şansı, gelir eğrisi, yatırımın geri dönüşü, sürekli araştırma, çağlar, hayatta kalma süresi |

Ajanlar iki araç kullanır:

- `tools/oyuncu/oyna.mjs` — gerçek oyun kodunu tarayıcısız açar
  (`tests/helpers/simulate.js` ile aynı yükleyici) ve tarzı gün gün oynatır.
  Her gün değişmezleri denetler: fırlatılan hata, konsol hatası, sayı
  olmayan değer, eksiye düşen stok, 0–100 dışı istikrar ya da ilişki, 2
  yıldan uzun savaş, 60 gün donan hazine, bir yıl 100'de kalan istikrar,
  kaydın geri okunması ve boyutu. Tarzlar `tools/oyuncu/personalar.mjs`
  içinde; ayrıca kıyas için hiçbir şey yapmayan `acemi` tarzı var.
- `tools/oyuncu/denge.mjs` — denge ajanının ölçüm aracı. Her ülke çifti
  için gösterilen kazanma şansını savaşın gerçek sonucuyla karşılaştırır;
  ekonomist ve tüccarın uzun oyununda 30 günde bir gelir, fiyat ölçeği,
  sanayinin geri dönüş süresi, sürekli araştırma ve çağ konularını okur;
  hiçbir şey yapmayan oyuncunun her zorlukta kaç gün yaşadığını ölçer.
  Eşikler (`ESIKLER`) dosyanın başında; eşik dışı değerler `denge.md`
  raporunun başına bulgu olarak yazılır.
- `tools/oyuncu/telefon.mjs` — oyunu Chromium'da açar, her sekmenin ekran
  görüntüsünü alır; yatay taşmayı, ekran dışı düğmeleri, 44 px'ten küçük
  dokunma hedeflerini, boş paneli ve tarayıcı hatalarını yazar.

Ajanlar otomatik bulguları körü körüne kopyalamaz; koda ve oyuna bakıp
doğrular, kendi gözlemlerini ve özellik önerilerini ekler.

## Geliştirme ekibi

| Ajan | Adı | Görevi | Kod yazar mı |
|---|---|---|---|
| `nova-tasarimci` | Defne | Bulguları tek listede birleştirir, özellik önerir, aşamalı tasarım notu ve kabul ölçütleri yazar | Hayır |
| `nova-kodcu` | Bora | Bir aşamayı `feature/<ad>` dalında yazar, kapıları geçirir, yerel commit atar | Evet |
| `nova-testci` | Ilgaz | Kabul ölçütlerini dener, eksik testleri yazar, kapıları koşar, oyuncu ajanlarıyla önce/sonra ölçer | Yalnız test |

## Canlı durum

Ekip çalışırken ana Claude oturumu görevin adım listesinde her satıra o işi
yapan ajanın adını ve ne yaptığını yazar, ör. "Bora (kodcu): vergi ekranı
gerçek geliri kullanıyor" ya da "Mizan (denge): 1.500 günlük ölçüm
koşuyor". Bir adım bitince satır ✓ olur ve sonucu yazılır. Ajanlar da
raporlarında ve notlarında kendilerini adlarıyla anar.

Push, PR ve birleştirme ana Claude oturumundadır. Her aşama ayrı bir PR'dır;
CI yeşil olunca birleştirilir ve sonraki aşamaya geçilir. Oyunun yönünü
değiştiren seçimler Mehmet'e sorulur.

## Elle çalıştırma

```sh
npm ci
node tools/oyuncu/oyna.mjs --yardim
node tools/oyuncu/oyna.mjs --hepsi                       # bütün tarzlar, varsayılan günlerle
node tools/oyuncu/oyna.mjs --persona savasci --ulke almanya --zorluk zor --gun 730 --tohum 1,2,3
node tools/oyuncu/denge.mjs --hizli                      # denge ölçümü, kısa deneme (tam koşu: seçeneksiz)
npx playwright install chromium                          # telefon için bir kez
node tools/oyuncu/telefon.mjs --genislik 360,412,1366
```

Başka bir Chromium kullanmak için `NOVA_CHROMIUM=/yol/chromium` verin.
Uzun oyun yavaştır: ekonomist tarzının 10 yılı birkaç dakika sürer.

## Yeni tarz eklemek

`tools/oyuncu/personalar.mjs` dosyasına `{ id, ad, anlatim, ulke, gun,
oyna(oyun, durum) }` biçiminde bir tarz ekleyin ve `personalar` listesine
koyun. `oyun` nesnesinin eylemleri (`yatirim`, `arastir`, `diplomasi`,
`savasIlan`, `baris`, `vergiUygula`, `yasaDegistir`, `kayitTuru`…)
`tools/oyuncu/surucu.mjs` içinde. Tarz yalnız oyuncunun da yapabildiğini
yapmalı; state'i elle değiştirmemeli. Sonra `.claude/agents/` altına aynı
düzende bir ajan dosyası yazın.
