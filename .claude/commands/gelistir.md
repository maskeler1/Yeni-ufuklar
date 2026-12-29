---
description: NOVA geliştirme ekibini (tasarımcı → kodcu → testçi) bir istek ya da inceleme listesi için aşama aşama çalıştır.
argument-hint: "<istek> | <ajan-ciktilari/.../tam-inceleme.md yolu ve madde numaraları>"
---

NOVA geliştirme ekibini şu iş için çalıştır: $ARGUMENTS

Canlı durum: işin adım listesini (görev sayfasındaki durum) her adımda
güncelle. Her satır işi yapan ajanın adıyla başlar: Defne (tasarımcı), Bora
(kodcu), Ilgaz (testçi), ör. "Bora (kodcu): 3. aşama yazılıyor". Adlar
`docs/AJANLAR.md` içinde.

Kurallar: `docs/NOVA-KURALLARI.md`. Oyunun yönünü değiştiren ya da kurallarla
çelişen bir seçim çıkarsa dur ve kullanıcıya sor.

1. `D=ajan-ciktilari/$(date +%F); mkdir -p $D`. `git switch main && git pull`.
2. **Tasarım:** `nova-tasarimci` ajanına Görev 2'yi ver (istek ya da
   madde numaraları ve varsa `tam-inceleme.md` yolu). O
   `$D/tasarim-<ad>.md` yazar ve işi aşamalara böler (her aşama bir PR).
   Notu oku; kullanıcıdan karar gerektiren bir şey varsa burada sor.
3. Her aşama için sırayla:
   1. **Kod:** `nova-kodcu` ajanına tasarım notunu ve aşama numarasını ver.
      O `feature/<ad>` dalında çalışıp yerel commit atar.
   2. **Test:** `nova-testci` ajanına aynı dalı ve notu ver. "Hazır değil"
      derse kodcuya geri dönen maddelerle 3.1'e dön (en çok üç tur; sonra
      kullanıcıya durumu yaz).
   3. **PR:** dalı push et, PR aç (açıklama Türkçe; Önce/Sonra paragrafları,
      kısa "Nasıl" bölümü, kapı sonuçları, oyuncu ajanı önce/sonra
      sayıları). CI'ı izle; kırmızıysa nedenini bulup kodcuya düzelttir.
   4. CI yeşil olunca: kullanıcının bu iş için birleştirme izni varsa
      (ör. "yeşil aşamayı sormadan birleştir" kuralı) birleştir ve sonraki
      aşamaya geç; yoksa birleştirmeyi kullanıcıya bırak.
4. Her birleşen aşamadan sonra kullanıcıya tek kısa özet; iş bitince
   gerekirse `/oyun-testi` ile doğrulama turu öner.
