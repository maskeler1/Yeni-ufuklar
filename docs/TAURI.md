# NOVA'nın Tauri 2 uygulamaları

NOVA, oyunun kodu hiç değişmeden Tauri 2 ile bilgisayar ve telefon
uygulaması olarak paketlenir. Web sürümü (`index.html`) ve Electron sürümü
olduğu gibi durur; Tauri bunların yanında ayrı bir paket yoludur.

## Ne nerede

| Dosya / klasör | Görevi |
| --- | --- |
| `src-tauri/` | Tauri'nin Rust kabuğu: pencereyi açar, oyunu içinde gösterir. |
| `src-tauri/tauri.conf.json` | Uygulama adı (NOVA), kimliği (`com.nova.strategy`), pencere boyutu, simgeler. Sürüm `package.json`'dan okunur. |
| `src-tauri/icons/` | Uygulama simgeleri (`icons/icon-1024.png`'den üretildi; Android'in uyarlanabilir ön katmanı güvenli alana göre elle küçültüldü). |
| `tools/tauri-web.mjs` | Pakete girecek web dosyalarını `tauri-web/` klasörüne kopyalar. Tauri derlemeden önce bunu kendisi çalıştırır. |
| `.github/workflows/tauri.yml` | Windows, macOS, Linux ve Android paketlerini GitHub'da üretir. |

Kayıtlar uygulamanın kendi web deposunda (localStorage) tutulur. Uygulama
içinde service worker kullanılmaz; güncellemeyi yeni kurulum getirir.

## Kurulum dosyalarını indirme

1. GitHub'da depoda **Actions** sekmesini aç.
2. Soldan **Tauri apps (desktop + Android)** iş akışını seç.
3. En üstteki yeşil (✓) çalışmayı aç. En son hâli istersen sağ üstte
   **Run workflow** → **Run workflow** ile yeni bir çalışma başlatabilirsin.
4. Sayfanın altındaki **Artifacts** bölümünden indir:
   - **NOVA-Tauri-Windows:** `.exe` kurulum sihirbazı ve `.msi`.
   - **NOVA-Tauri-macOS:** `.dmg` (Apple Silicon ve Intel Mac'lerde çalışır).
   - **NOVA-Tauri-Linux:** `.AppImage`, `.deb`, `.rpm`.
   - **NOVA-Tauri-Android:** test APK'sı.

Dosyalar 30 gün saklanır. İş akışı `main`'e her oyun değişikliğinde ve
`v` ile başlayan her etikette kendiliğinden çalışır; oyun kodunu değiştiren
PR'larda da derler.

### Açılış duman testi

Linux derlemesinden sonra uygulama sanal ekranda (`xvfb-run`) açılır ve
kurulum ekranı beklenir. Bunu Rust kabuğundaki küçük bir eklenti yapar;
yalnız `NOVA_SMOKE` ortam değişkeni varken eklenir, oyunun kendisine bir şey
katmaz. Yerelde de denenebilir:

```sh
npm run tauri -- build
NOVA_SMOKE=1 xvfb-run -a src-tauri/target/release/nova   # NOVA_SMOKE_OK yazar
```

Çıkış kodu 0 ise kurulum ekranı göründü; 1 sayfada hata ya da kurulum ekranı
yok, 2 ise 90 saniyede sonuç gelmedi.

### Telefonda

- Android geri tuşu açık pencereyi ya da Menü'yü kapatır; oyun ekranında
  pencere yokken uygulamadan çıkar.
- "Dışa aktar" Android uygulamasında dosya indirmeyebilir; bildirim bu
  durumda Menü → **Kayıt kodunu al** yolunu gösterir. Kayıt kodu ve
  **Paylaş** her yerde çalışır.
- Ekranın kenarına kadar çizimde (Android 15) üst çubuk ve alt sekme çubuğu
  sistem çubuklarının altına girmez (`viewport-fit=cover` ve güvenli alan
  boşlukları). Telefon yan çevrilince sekmeler solda dar bir sütuna geçer.

### İmzasız olmanın sonucu

Paketler henüz imzalı değil, bu yüzden ilk açılışta uyarı çıkar:

- **Windows:** "Windows kişisel bilgisayarınızı korudu" → **Ek bilgi** →
  **Yine de çalıştır**.
- **macOS:** uygulamaya sağ tıkla → **Aç** → **Aç**. Olmazsa **Sistem
  Ayarları → Gizlilik ve Güvenlik** altında **Yine de Aç**.
- **Android:** APK'yı telefona at, açınca "bilinmeyen kaynaklardan
  yükleme" iznini ver. Test APK'sı 64 bit ARM telefonlar içindir (son
  yılların neredeyse tüm telefonları).

## Bilgisayarda kendin derlemek

Gerekenler: Node.js 22, Rust (https://rustup.rs) ve işletim sisteminin
Tauri bağımlılıkları (https://v2.tauri.app/start/prerequisites/).

```sh
npm run tauri -- dev     # geliştirme penceresi
npm run tauri -- build   # kurulum dosyaları: src-tauri/target/release/bundle/
```

## iOS: son adımlar senin Mac'inde

iOS uygulaması yalnız Xcode'lu bir Mac'te derlenip Apple hesabıyla
imzalanabilir. Proje hazır; aşağıdaki adımlar bir kez yapılır.

### Gerekenler

- macOS ve App Store'dan **Xcode** (kurduktan sonra bir kez açıp
  bileşenlerin kurulmasını bekle).
- Terminalde: `xcode-select --install`
- **Homebrew** (https://brew.sh), ardından `brew install cocoapods`
- **Node.js 22** ve **Rust** (https://rustup.rs). Sonra:
  `rustup target add aarch64-apple-ios x86_64-apple-ios aarch64-apple-ios-sim`
- Kendi telefonunda denemek için ücretsiz Apple kimliği yeter. App Store'a
  göndermek için yıllık ücretli **Apple Developer Program** üyeliği gerekir.

### Adımlar

1. Depoyu Mac'e indir ve klasöre gir:
   ```sh
   git clone https://github.com/maskeler1/Yeni-ufuklar.git
   cd Yeni-ufuklar
   ```
2. Apple takım kimliğini (Team ID) bul: Xcode → **Settings** → **Accounts**
   → hesabını ekle → takımın yanında yazan 10 karakterlik kod. Bunu
   terminale ver:
   ```sh
   export APPLE_DEVELOPMENT_TEAM=ABCDE12345   # kendi kodunla değiştir
   ```
3. iOS projesini üret (bir kez):
   ```sh
   npm run tauri -- ios init
   npm run tauri -- icon icons/icon-1024.png
   git checkout -- src-tauri/icons/android
   ```
   Son satır, Android'in elle hazırlanmış simge katmanlarını geri getirir.
   Bu, `src-tauri/gen/apple/` klasörünü oluşturur (depoya eklenmez).
4. Simülatörde ya da kabloyla bağlı iPhone'da dene:
   ```sh
   npm run tauri -- ios dev
   ```
   iPhone'da ilk kez: **Ayarlar → Genel → VPN ve Aygıt Yönetimi** altında
   geliştirici sertifikana güven.
5. App Store için paket:
   ```sh
   npm run tauri -- ios build --export-method app-store-connect
   ```
   Çıkan `.ipa` dosyası `src-tauri/gen/apple/build/` altında olur.
   Xcode'da da açabilirsin: `npm run tauri -- ios open` →
   **Product → Archive** → **Distribute App**.
6. Yüklemeden önce App Store Connect'te (https://appstoreconnect.apple.com)
   uygulama kaydını `com.nova.strategy` kimliğiyle açman gerekir.

## Sonra yapılacaklar (senin tarafında)

- **Android imzası (Google Play için):** kendi anahtarını oluşturup GitHub
  depo gizlilerine (Secrets) eklemen gerekir; Play Console hesabı ücretlidir.
- **Windows ve macOS imzası:** uyarısız kurulum için kod imzalama sertifikası
  (Windows) ve Apple Developer üyeliği ile noter onayı (macOS) gerekir.
