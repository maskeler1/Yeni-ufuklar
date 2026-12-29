---
description: NOVA'yı bütün oyuncu ajanlarıyla oynat ve tek bir A'dan Z'ye inceleme listesi çıkar (koda dokunmaz).
argument-hint: "[gün sayısı ya da odak, ör. 'savaş' — boş bırakılabilir]"
---

NOVA'nın tam oyun testini yap. İstenen odak ya da not: $ARGUMENTS

Canlı durum: koşu boyunca adım listesinde her ajan için bir satır tut ve
satırı ajanın adıyla başlat: Kartal (savaşçı), Deniz (tüccar), Ekin
(ekonomist), Tufan (kaotik), Ada (telefon), Mizan (denge), Defne
(tasarımcı). Ajan bitince satırı ✓ yap ve kaç bulgu çıktığını yaz.

Kurallar: `docs/NOVA-KURALLARI.md`. Bu komut oyunun koduna dokunmaz; bütün
çıktılar `ajan-ciktilari/<bugünün tarihi>/` altına gider (git'e girmez).

1. Klasörü kur ve sürümü not et: `D=ajan-ciktilari/$(date +%F); mkdir -p $D`,
   `node -p "require('./package.json').version"`.
2. Ortak taban koşusu (bütün tarzlar, karşılaştırma için):
   `node tools/oyuncu/oyna.mjs --hepsi --cikti $D` → `$D/ozet.md`.
3. Oyuncu ajanlarını **aynı anda** başlat (Agent aracı, her biri ayrı
   çağrı, hepsi tek mesajda): `oyuncu-savasci`, `oyuncu-tuccar`,
   `oyuncu-ekonomist`, `oyuncu-kaotik`, `oyuncu-telefon`, `oyuncu-denge`.
   Her birine klasör
   yolunu (`$D`), sürümü ve varsa odağı ver. Her biri
   `$D/bulgular-<tarz>.md` yazar.
4. Hepsi bitince `nova-tasarimci` ajanını başlat: Görev 1 (tam inceleme
   listesi) için klasörü ver. O `$D/tam-inceleme.md` yazar.
5. `tam-inceleme.md`'yi kendin oku. Eksik bir sekme ya da tarz varsa ilgili
   ajanı o eksik için bir kez daha çalıştır ve tasarımcıya listeyi
   güncellettir. Amaç tek seferde eksiksiz liste.
6. Kullanıcıya kısa bir özet ver: kaç oyun ve gün oynandı, kaç hata (A/B/C)
   ve kaç özellik çıktı, en önemli 3–5 madde, Mehmet'in kararını bekleyen
   konular ve raporun yolu. Düzeltmeye kendiliğinden başlama; kullanıcı
   isterse `/gelistir` ile devam edilir.
