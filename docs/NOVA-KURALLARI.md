# NOVA'nın değişmez kuralları

Bu dosya, NOVA üzerinde çalışan bütün ajanların (oyuncu ajanları ve
geliştirme ekibi) uyması gereken kararları toplar. Bunlar oyunun sahibi
Mehmet'in verdiği kararlardır. Bir ajan bunlardan birine aykırı bir öneri,
plan ya da kod üretmez; bir bulgu bunlarla çelişiyorsa bunu açıkça yazar ve
kararı Mehmet'e bırakır.

## Oyunun yönü

1. **Sonsuz oyun.** Oyunun sabit bir sonu yoktur. Zafer koşulu, sıralama,
   rakip puanı ya da "dünya birincisi" tablosu eklenmez. Kişisel zafer hedefi
   isteğe bağlı kalır, zorunlu hâle getirilmez. Yenilgi (çöküş, iflas,
   ayaklanma) vardır.
2. **Seçim yok.** Seçimler, seçim kampanyası, muhalefet ve erken seçim 0.46.0'da
   kaldırıldı; geri getirilmez. Oyuncu ülkeyi doğrudan yönetir. Meclis kalır:
   yasa ve vergi değişikliği %50 destekle geçer.
3. **Gerçek yerel paralar.** Her ülke kendi gerçek parasını kullanır,
   fiyatlar yerel alım gücüne göre ölçeklenir. Tek bir ortak para birimine
   dönülmez.
4. **Yalnız iki hız.** 1× = 1 oyun günü 60 saniye, 2× = 1 oyun günü 30 saniye.
   Daha hızlı hız (3×–64×) eklenmez; eski kayıtlar 2× ile açılır.
5. **Harita işleri NOVA Harita'da.** Eski NOVA'ya bütün ülkeleri haritada
   gösterme, savaşı harita üzerinde oynatma ve bölgesel isyan eklenmez. Bunlar
   ayrı uygulama NOVA Harita'nın (Godot) işidir.
6. **Masaüstü ve telefon.** Oyun Windows ve Android'de Tauri 2 kabuğuyla
   çalışır (`src-tauri/`, `docs/TAURI.md`). Oyun kodu Tauri için ayrıca
   değiştirilmez; 360 px telefon ekranı birinci sınıf hedeftir.

## Çalışma biçimi

7. **İnceleme tek seferde, A'dan Z'ye.** Bir inceleme turu bütün hataları ve
   eklenebilecek özellikleri tek listede verir. "Bir tur daha bakınca yeni
   eksikler çıktı" durumu istenmez. Bunun için her inceleme bütün sekmeleri,
   bütün oyuncu tarzlarını ve uzun oyunları kapsar.
8. **Aşama başına bir PR.** İş aşamalara bölünür, her aşama ayrı bir PR'dır.
   CI yeşil olunca aşama birleştirilir ve sonraki aşamaya geçilir (Mehmet bunu
   her seferinde sorulmadan istiyor). Oyunun yönünü değiştiren seçimler ise
   Mehmet'e sorulur.
9. **Eski kayıtlar açılır.** Hiçbir değişiklik eski bir kaydı bozamaz. Kayıt
   şeması değişirse `save-validation.js` ve geriye dönük okuma güncellenir,
   bunun için test yazılır.
10. **Metinler iki dilde.** Oyun içi metinler `{ tr, en }`; kabuk metinleri
    i18n sözlüğünde TR ve EN. Yeni `src/core` modülünde `CONTRIBUTING.md`
    kontrol listesi uygulanır.

## Kalite kapıları

Bir PR şunlar geçmeden "hazır" sayılmaz:

```sh
npm run lint
npm test
npm run format:check
node tests/e2e/faz1.js   # … CONTRIBUTING.md'deki sırayla, sunucu açıkken
```

CI (`.github/workflows/e2e.yml`) aynı kapıları koşar. Kırmızı bir kapı
kapatılmaz, atlanmaz, test silinip geçilmez: hatanın kendisi düzeltilir.
