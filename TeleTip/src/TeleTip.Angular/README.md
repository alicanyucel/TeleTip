# Teletıp Angular
<img width="1884" height="953" alt="image" src="https://github.com/user-attachments/assets/f79be1b6-6aba-452a-9ffc-277e8ab3a3f2" />


Angular arayüzü hasta, doktor ve operatör kayıt/girişini ve ürün yönetimini; hasta ve doktor için abonelik işlemleri, genel bakış, görüşmeler, gündem ve mesajlar, belirtiler, bildirimler, takip görevleri, kişisel veri indirme ve başvuruları ile bazı sağlık kayıtlarını sunar. Backend'deki diğer iş akışlarının ekranları henüz tamamlanmamıştır. Görüşme ayrıntı sayfasında, görüşme devam ederken görüntülü görüşme paneli bulunur (doktor teklif başlatır, hasta yanıtlar). Panel şu an sabit STUN adresini kullanır; backend'in TURN ICE endpoint'i henüz çağrılmaz.

## Angular sayfaları

| Sayfa | Rota | Erişim ve kapsam |
| --- | --- | --- |
| Giriş ve kayıt | `/login`, `/register` | Herkese açık; e-posta/şifre ve QR kod ile giriş, hesap oluşturma. |
| QR giriş onayı | `/qr-approve` | Oturumu açık kullanıcı; başka bir cihazdaki QR giriş oturumunu onaylama. |
| Genel bakış | `/dashboard` | Giriş yapan kullanıcı; role göre bağlantılar ve özet. |
| Profil | `/profile` | Hasta ve doktor; profil güncelleme ve pasife alma. |
| Hasta ve doktorlar | `/patients`, `/doctors` | Hasta listesi doktora; doktor listesi hasta ve doktora açık. |
| Görüşmeler | `/consultations`, `/consultations/new`, `/consultations/:id` | Hasta ve doktor; liste, ajanda, planlama, durum, mesajlar ve hazırlık kontrolü. |
| Bekleme listesi | `/waitlist` | Hasta ve doktor; uygunluk, teklif ve kabul işlemleri. |
| Bakım toplantıları | `/care-conferences` | Hasta ve doktor; toplantı kayıtları, paylaşım izni, notlar, kararlar ve görevler. |
| Bakım planları | `/care-plans` | Hasta ve doktor; planlar, hedef ilerlemesi ve doktor değerlendirmeleri. |
| Takip görevleri | `/care-tasks` | Hasta ve doktor; özet, durum/tarih/hasta/toplantı filtreleri, ayrıntı, düzenleme, yeniden atama ve durum işlemleri. |
| Acil durum | `/emergency` | Hasta, doktor ve operatör; uygulama içi kayıt ve filo işlemleri. **112 bağlantısı değildir.** |
| Cihazlar ve IoT | `/devices`, `/iot-devices` | Hasta ve doktor; cihaz listesi, IoT cihaz ve ölçüm işlemleri. |
| Sağlık kayıtları | `/measurements`, `/prescriptions`, `/reports`, `/analyses` | Hasta ve doktor; listeler, yetkiye bağlı kayıt ve blockchain işlemleri. |
| Ölçüm analizi | `/measurement-insights` | Hasta ve yetkili doktor; ölçüm eğilimleri, özetler ve dönem karşılaştırması. |
| DICOM | `/dicom` | Hasta ve doktor; dosya ve metadata işlemleri, görüntüleyici değil. |
| Radyoloji | `/radiology` | Hasta ve doktor; radyoloji istekleri, raporlar ve rolüne uygun işlemler. |
| Bildirimler | `/notifications` | Hasta ve doktor; gelen kutusu ve bildirim tercihleri. |
| Belirtiler | `/symptoms` | Hasta; belirti kaydı ve geçmişi. |
| Kişisel veriler | `/privacy` | Hasta ve doktor; veri indirme ve kişisel veri başvuruları. |
| Ürünler | `/products` | Giriş yapan kullanıcı; ürün ve stok yönetimi. |
| Abonelik | `/subscriptions`, `/subscriptions/success`, `/subscriptions/failure` | Hasta ve doktor; abonelik ve ödeme dönüşü. |
| Sayfa bulunamadı | `/not-found` | Bilinmeyen adresler bu sayfaya yönlendirilir. |

Ön yüz rotaları oturum açmadan erişilebilir. Tablodaki roller, ilgili işlemlerin amaçlanan kullanıcılarını belirtir; gerçek veri ve işlemlerde yetki kontrolünü backend yapar ve giriş gerekebilir. Bazı ekran kontrolleri oturumdaki role göre gösterilir. Sayfaların varlığı, bütün backend endpointlerinin veya harici entegrasyonların tamamlandığı anlamına gelmez.

Üst menüden açık ve koyu tema arasında geçiş yapılabilir. Tercih tarayıcıda saklanır; saklama engelliyse seçim yalnızca mevcut sayfada geçerli olur.

Kayıt listelerindeki arama, seçili metin alanlarında Türkçe büyük/küçük harf ayrımı yapmadan çalışır. İstemcide yüklenen listeler 10'ar kayıtla sayfalanır. Sunucudan zaten sayfalı gelen mesajlar, belirtiler, bildirimler ve görevlerde arama yalnızca görüntülenen sayfayı kapsar; diğer sonuçlar için sayfa değiştirilmelidir. Açılır seçimler sayfalanmaz.

Hasta ve doktorlar görüşme bekleme listesini de kullanabilir: hasta uygunluk aralığıyla listeye katılır, doktor saat teklif eder ve hasta teklifi kabul ederek görüşme oluşturabilir veya kaydını iptal edebilir.

Bakım planlarında hasta kendi planlarını, doktor ise erişebildiği hastaların planlarını görüntüler. Plan sahibi doktor plan ve hedefleri yönetebilir, değerlendirme kaydedebilir; hasta ve yetkili doktor hedef ilerlemesini güncelleyebilir. Plan listesi sunucuda sayfalanır ve arama yalnızca yüklenen sayfayı kapsar; hedef ve değerlendirme listeleri istemcide sayfalanır. Planlar tıbbi değerlendirmenin yerine geçmez.

Ölçüm analizi en fazla 90 günlük dönemleri, günlük/haftalık/aylık eğilimleri, takvimi, cihazları ve seçilen türün ayrıntılarını gösterir. Sonuçlar tıbbi yorum veya tanı değildir; UTC günleri yerel tarihten farklı olabilir. Sunucunun tür bazlı karşılaştırmaları farklı birimleri birleştirdiğinden birden fazla birim bulunan türlerde ayrıntı ve dönem karşılaştırması engellenir. Standart sapma en fazla 2.000 kayıt kullanır. Sayfalı ölçüm listelerinde arama yalnızca yüklenen sunucu sayfasındadır.

Bildirim ekranında okunma durumu, özetler, tür/tarih/görüşme filtreleri ve filtreye göre toplu okundu işlemleri bulunur. Günlük özet 90, tarih aralığı filtresi 180 günle sınırlıdır. E-posta ve SMS tercihi teslim garantisi değildir; backend sağlayıcısının ayrıca yapılandırılması gerekir.

Görüşme ajandasında yaklaşan, UTC günündeki, onayı eksik, tarih aralığındaki ve geçmiş görüşmeler ile durum özeti görüntülenebilir. Tarih aralığı yerel saatle girilir ve en fazla 90 gündür; yaklaşan ve onaysız listeler en fazla 50 kayıt gösterir. Görüşme ayrıntılarında katılım onay zamanları görüntülenebilir. Atanmış doktor hazırlık kontrolü kaydedebilir ve geçmişini görebilir. Bu kontrol hukuki onam veya klinik değerlendirmenin kanıtı değildir; işaretli maddeler doktorun beyanıdır.

Bakım toplantılarında hasta paylaşım izni yönetilir; yetkili kullanıcılar toplantı notlarını, kararları ve takip görevlerini görebilir. Doktorlar kayıt oluşturabilir, izin varsa doktor davet edebilir ve görev ekleyebilir. Bekleyen davetler liste API'sinde görünmediğinden daveti kabul etmek için güvenli yoldan edinilmiş toplantı numarası gerekir. Bu ekran görüntülü toplantı veya bildirim teslimi sağlamaz. Doktorun isteğe bağlı yapay zekâ özeti, toplantı bilgilerini ve hastanın son ölçümlerini sunucuda yapılandırılan servise gönderebilir; gerekli izinler önceden doğrulanmalıdır. Sonuç klinik karar değildir.

Hasta ve doktorlar profillerini güncelleyebilir veya pasife alabilir. Profil değişiklikleri giriş hesabı bilgilerini değiştirmez; profilin pasife alınması giriş hesabını silmez. Doktorlar yetkili oldukları klinik kayıtları düzenleyebilir. Reçete ve rapor değişiklikleri mevcut sunucu bütünlük imzasını kaldırır; bu imza resmi e-imza veya e-reçete değildir.

Acil durum ekranındaki kayıtlar uygulama içindir; resmi 112 entegrasyonu değildir. Gerçek acil durumlarda 112 aranmalıdır. Filo listesi elle yenilenir; seçili araç takibi beş saniyede bir yenilenir ve bağlantı varsa canlı konum bildirimlerini alır. Gösterilen konum eski olabilir; uçtan uca doğrulama yapılmadan gerçek acil durum operasyonlarında kullanılmamalıdır.

Acil durum servislerinde harita rotası ve tahmin işlemleri konumları sunucuda yapılandırılan harita sağlayıcısına gönderebilir; bu işlemler canlı trafik veya resmi acil araç yönlendirmesi sağlamaz. Yol mesafesi ve tahmini süre, yapılandırılmış rota servisi çalışmıyorsa gösterilmez. Konumları üçüncü taraf bir servise göndermeden önce veri paylaşımı ve gizlilik gereksinimlerini doğrulayın. Tek kullanımlık paylaşım kapsülleri için servis metotları mevcuttur. Bu belirteçler gizlidir ve URL'ye eklenmemelidir. Kapsülü elinde bulunduran kişi, kapsül geçerliyken izin verilen sağlık özetini görebilir.

Ambulansın içindeki cihazda, yetkili kullanıcı **Acil durum → ambulans → Yönet → GPS paylaşımını başlat** seçeneğiyle konum izni verir. Yeni cihaz anahtarı üretildiğinde o ambulansın önceki cihaz anahtarı geçersiz olur. Tarayıcıda sayfayı açık tutmak gerekir; telefon kilidi veya arka plana alma konum gönderimini durdurabilir. Android uygulamasında, kesin konum ve bildirim izinleriyle ön plan servisi başlar ve paylaşım sürerken bildirim görünür; servis işletim sistemi tarafından durdurulabilir ve yeniden başlatılması gerekebilir. Paylaşımı yönetim panelinden veya Android bildirimindeki **Durdur** düğmesinden durdurun. Hiçbir yöntem beş saniyede bir konum veya kesintisiz bağlantı garantilemez.

Telefon, sunucuya geçerli sertifikalı HTTPS üzerinden erişebilmelidir. Android derlemesinden önce `src/app/environments/environment.ts` içindeki `apiUrl` değerini telefonun erişebileceği HTTPS API adresine ayarlayın; `localhost` telefonun kendisidir. Gerçek GPS cihazı veya takip sistemi, cihaz anahtarıyla `PUT /api/emergency/ambulances/{id}/device-location` isteği gönderebilirse aynı API'yi kullanabilir; farklı protokoller için cihaza özgü entegrasyon gerekir. Anahtarları kod, URL veya günlüklere yazmayın. Gerçek cihaz, ağ kopması, izin reddi ve sunucu arızası testleri tamamlanmadan acil sevk için kullanmayın.

DICOM ekranı dosya yükleme/indirme ve metadata işlemlerini sunar; görüntüleyici veya tanı aracı değildir. İsteğe bağlı metadata yorumu için sağlık bilgileri içerebilen metadata sunucuda yapılandırılan yapay zekâ servisine gönderilir; piksel verisi analiz edilmez.

Radyoloji ekranında doktor istek oluşturabilir, atama yapabilir; atanan doktor rapor ve iş durumunu yönetebilir. Hasta kendi istek ve raporlarını, taslak ve ön rapor etiketleriyle görüntüler. İstek, iş listesi ve rapor listesi sunucuda en fazla 200 kayıtla sınırlıdır; arama ve sayfalama yüklenen kayıtlar üzerinde çalışır. İmzalama ve doğrulama, resmi elektronik imza veya imzalayanın kimlik doğrulaması değil, sunucu bütünlük kaydıdır. Düzeltme rapor içeriğini değiştirir ve mevcut bütünlük imzasını kaldırır. Kritik sonuç için uygulama içi onay bildirim teslimini garanti etmez; önceki onay durumu listede gösterilmez. Canlı klinik kullanım öncesinde yetkilendirme ve iş akışları uçtan uca doğrulanmalıdır.

## Son eklenen özellikler

- **QR Kod ile Giriş (`/login`, `/qr-approve`):** Giriş ekranında **QR Kod ile Giriş** sekmesi seçildiğinde sunucuda 2 dakikalık tek kullanımlık QR oturumu (`POST /api/auth/qr-session`) başlatılır ve `qrcode` paketiyle dinamik QR görseli üretilir. Ekranda canlı geri sayım ve onay durumu gösterilir; oturumu açık olan başka bir cihazdan `/qr-approve` bağlantısı onaylandığında (`POST /api/auth/qr-session/{sessionId}/approve`) giriş ekranı otomatik olarak oturum açar.
- **Canlı Yardım Chatbot'u (`LiveSupportChatComponent`):** Uygulamanın sağ alt köşesindeki **Canlı Yardım** düğmesiyle açılan, üst başlığından sürüklenebilen ve genişletilebilen destek penceresi (lazy chunk). Kategori sekmeleri (`Görüşme`, `Sağlık & Ölçüm`, `Görüntüleme`, `Acil & Destek`, `Hesap & Plan`), hızlı sorular ve Türkçe anahtar kelime eşleştirme ile kullanıcıyı doğrudan ilgili Angular sayfasına yönlendirir.
- **Takip Görevleri ve Abonelik İyileştirmeleri:** `/care-tasks` sayfası `care-action-items` API grubundaki tüm liste, filtre, özet, düzenleme ve yeniden atama uçlarına bağlanmıştır. `/subscriptions` sayfası durum rozetli özet kartı, fiyatlandırma grid'i ve 2 sütunlu fatura formuyla yenilenmiştir (yıllık plan `2.600 TRY`).
- **Ortak Hata ve Tekrar Dene Tasarımı:** Tüm `[role="alert"]` hata kutuları ve içindeki **Tekrar dene** düğmeleri açık/koyu tema uyumlu renkler ve yenileme ikonuyla ortak CSS üzerinden biçimlendirilmiştir.
- **Ortak Türkçe Takvim Seçici (`CalendarOverlayComponent`):** Uygulamadaki tüm `date` ve `datetime-local` tarih/saat alanlarına tıklandığında ay/yıl seçimi, saat-dakika seçici, **Bugün** ve **Temizle** butonlarıyla ortak Türkçe takvim penceresi açılır.
- **Canlı Ambulans Takibi ve Rota Haritası (`/emergency`):** Atanan ambulanslar ve filo araçları için SVG rota haritası, hareket eden ambulans ikonu, tahmini kalan süre (dk) ve mesafe (km), **Olaya ata** / **Takip et** aksiyonları, `/hubs/emergency` SignalR + 15 saniyelik canlı yenileme ve tek tıkla **Canlı Ambulans Demosu** bulunur (`OSRM` çevrimdışıysa backend `TeleTip Tahmini Rota` döndürür).
- **İlk Admin Kullanıcısı (Backend Middleware):** Veritabanında hiç kullanıcı yokken `InitialAdminSeedMiddleware` ilk açılışta tüm yetkilere (`Admin` rolü — Doktor, Hasta ve Operatör yetkileri) sahip varsayılan hesabı hashleyerek oluşturur:
  - **E-posta (Kullanıcı adı):** `admin@teletip.local`
  - **Şifre:** `Alican123.`

## Bağımlılıklar ve API

Angular 22 ile `ngx-toastr` 20'nin peer bağımlılığı resmen uyumlu değildir. Bu nedenle paketleri aşağıdaki komutla yükleyin; bağımlılık değişikliklerinde uyumluluğu tekrar doğrulayın:

```powershell
npm ci --legacy-peer-deps
```

Angular API adresi üretim ortamında (`src/app/environments/environment.ts`) `https://localhost:7139/api`, yerel geliştirme ortamında (`src/app/environments/environment.development.ts`) ise `/api` olarak ayarlanmıştır; `ng serve` geliştirme isteklerini `proxy.conf.json` üzerinden backend'e (`https://localhost:7139` ve `/hubs` için `http://localhost:5270`) yönlendirir. Backend'i HTTPS profiliyle başlatın ve farklı bir ortamda API adresini/CORS izinlerini o ortama göre yapılandırın.

Görüşme sohbetinde canlı güncellemeler için `/hubs/consultation` SignalR bağlantısı kullanılır; `/hubs` proxy hedefi API adresinden bağımsızdır ve canlı sohbet sunucusuna göre ayarlanmalıdır. Canlı bağlantı yoksa sohbet geçmişi elle yenilenebilir ve mesajlar HTTP üzerinden gönderilir. Sunucu ortamında `/hubs` için WebSocket destekli proxy gerekir.

Hasta ve doktorlar IoT cihazlarını ve cihaz ölçümlerini yönetebilir. Doktorlar ölçüm, reçete, rapor ve analiz listelerinde ilgili kaydın blockchain kaydını görüntüleyebilir, özetini kaydedebilir veya kaydı iptal edebilir. Zincir kaydını görüntülemek tek başına güncel sağlık kaydının bütünlüğünü doğrulamaz. Blockchain işlemleri yapılandırılmış ve erişilebilir bir backend entegrasyonu gerektirir.

`/devices` sayfasında yetkili hasta ve doktorlar TeleCare cihaz kayıtlarını düzenleyebilir veya arşivleyebilir. Arşivleme cihazı fiziksel olarak kapatmaz ve veri gönderimini durdurduğunu garanti etmez. `/iot-devices` sayfası ayrı IoT endpoint'lerini kullanır.

## Android uygulaması (Capacitor)

Capacitor Android uygulaması aynı Angular arayüzünü, rotalarını ve `src/app/services` altındaki API servislerini kullanır; bunlar Android projesine web bundle olarak dahil edilir. Geliştirme sırasında değişiklikleri Android projesine aktarmak ve APK üretmek için Angular klasöründe:

```powershell
$env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
$env:ANDROID_SDK_ROOT = $env:ANDROID_HOME
npm run android:apk
```

Debug APK `android/app/build/outputs/apk/debug/app-debug.apk` konumunda oluşturulur. Android Studio'da açmak için `npx cap open android` komutunu kullanın.

Backend henüz hazır değilse uygulamanın arayüzü açılır; giriş, API ve canlı güncelleme servisleri çalışır durumda bir backend gerektirir. Backend kullanıma açıldığında `src/app/environments/environment.ts` içindeki `apiUrl` değerini telefonun erişebileceği HTTPS API adresine güncelleyin (`https://localhost:7139/api` telefonun kendisini gösterir), ardından APK'yı yeniden oluşturun. HTTP servisleri Capacitor'un native HTTP desteğini kullanır; SignalR canlı bağlantıları aynı API sunucusunun `/hubs` uçlarına bağlanır. Canlı SignalR kullanımı için backend'in HTTPS/WebSocket erişimi de açık olmalıdır.

## Docker

Bu klasörde `docker compose up --build` komutu Angular uygulamasını `http://localhost:4200` adresinde sunar. Container yalnızca ön yüzü çalıştırır; backend ayrıca çalışıyor olmalıdır. Angular API istekleri varsayılan olarak tarayıcıdan doğrudan `https://localhost:7139/api` adresine gider; `localhost` tarayıcının çalıştığı makineyi ifade eder. Docker API'sine veya uzak bir sunucuya erişmek için derlemeden önce environment adresini ve backend CORS ayarlarını uygun şekilde değiştirin.

Nginx üzerinden yönlendirilen `/hubs` istekleri için container içinden erişilebilen adresi `API_UPSTREAM` ile belirtin. Örneğin Windows PowerShell'de yerel `5270` portu için:

```powershell
$env:API_UPSTREAM = "http://host.docker.internal:5270"
docker compose up --build
```

Adresin sonunda `/` veya `/api` bulunmamalıdır. Bu ayar, environment içindeki doğrudan API adresini değiştirmez. Linux'ta `host-gateway` ana makineye erişim sağlar; backend yalnızca `127.0.0.1` üzerinde dinliyorsa container'dan erişilemeyebilir. Ortamınıza uygun bir dinleme adresi veya ortak Docker ağı kullanın. Compose varsayılan olarak ön yüzü yalnızca yerel makineye açar. Nginx Angular rotalarını `index.html` dosyasına yönlendirir.

Abonelik ödemesi Iyzico üzerinde tamamlanır; arayüz kart bilgisi toplamaz. Backend'in Iyzico callback adresi sağlayıcı tarafından erişilebilir olmalı ve `SuccessRedirectUrl` / `FailureRedirectUrl` değerleri Angular uygulamasındaki `/subscriptions/success` ve `/subscriptions/failure` yollarına yönlendirmelidir. Farklı backend ve frontend origin'lerinde varsayılan göreli yönlendirmeler frontend adresine değil backend origin'ine gider; ortam için tam frontend URL'lerini yapılandırın. Dönüş URL'si ödeme kanıtı değildir: arayüz gerçek durumu `current` endpoint'inden okur. Canlıya almadan önce sağlayıcının test ortamında uçtan uca doğrulayın.

Oturum belirteci sekme boyunca `sessionStorage` içinde tutulur; bu yaklaşım XSS riskine karşı koruma sağlamaz. JWT çözümleme yalnızca istemci tarafında sürenin kontrolü içindir; yetkilendirme backend tarafından yapılır.

This project was generated using [Angular CLI](https://github.com/angular/angular-cli) version 22.3.0.

## Development server

Yerel geliştirme sunucusunda giriş ekranında ayrı bir **Yerel Geliştirme** paneli olarak sunulan **Doktor arayüzünü demo olarak aç** seçeneğiyle hesap oluşturmadan arayüz gezilebilir. Demo yalnızca `localhost` / `127.0.0.1` üzerinde ve development derlemesinde açılır; gerçek oturum oluşturmaz, veriler yüklenmez, API ve SignalR işlemleri engellenir. Üretim derlemesinde demo kapalıdır. Demo gerçek sağlık hizmeti veya yetkilendirme testi değildir.

To start a local development server, run:

```bash
ng serve
```

Once the server is running, open your browser and navigate to `http://localhost:4200/`. The application will automatically reload whenever you modify any of the source files.

## Code scaffolding

Angular CLI includes powerful code scaffolding tools. To generate a new component, run:

```bash
ng generate component component-name
```

For a complete list of available schematics (such as `components`, `directives`, or `pipes`), run:

```bash
ng generate --help
```

## Building

To build the project run:

```bash
ng build
```

This will compile your project and store the build artifacts in the `dist/` directory. By default, the production build optimizes your application for performance and speed.

## Running unit tests

To execute unit tests with the [Vitest](https://vitest.dev/) test runner, use the following command:

```bash
ng test
```

## Running end-to-end tests

For end-to-end (e2e) testing, run:

```bash
ng e2e
```

Angular CLI does not come with an end-to-end testing framework by default. You can choose one that suits your needs.

## Additional Resources

For more information on using the Angular CLI, including detailed command references, visit the [Angular CLI Overview and Command Reference](https://angular.dev/tools/cli) page.
