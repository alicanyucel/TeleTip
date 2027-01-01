# Teletıp Angular
<img width="1884" height="953" alt="Teletıp uygulaması" src="https://github.com/user-attachments/assets/f79be1b6-6aba-452a-9ffc-277e8ab3a3f2" />


Angular arayüzü hasta, doktor ve operatör kayıt/girişini ve ürün yönetimini; hasta ve doktor için abonelik işlemleri, genel bakış, görüşmeler, gündem ve mesajlar, belirtiler, bildirimler, takip görevleri, kişisel veri indirme ve sağlık kayıtlarını sunar. İlaç uyumu, hasta ölçüm analizleri, FHIR dışa aktarımı, belirti analitiği, rapor sadeleştirme ve tek kullanımlık acil durum paylaşımı için kullanıcı ekranları da eklenmiştir. Bazı sunucu iş akışları ve harici entegrasyonlar hâlâ arayüzde yer almaz. Görüşme ayrıntı sayfasında, görüşme devam ederken görüntülü görüşme paneli bulunur (doktor teklif başlatır, hasta yanıtlar). Panel şu an sabit STUN adresini kullanır; sunucunun TURN ICE uç noktası henüz çağrılmaz.

## Angular sayfaları

| Sayfa | Rota | Erişim ve kapsam |
| --- | --- | --- |
| Giriş ve kayıt | `/login`, `/register` | E-posta/şifre veya QR kod ile giriş; kayıt ekranından hasta, doktor ya da operatör hesabı oluşturma. Telefon tüm roller için zorunludur; hasta için doğum tarihi, doktor için uzmanlık/lisans bilgileri ve yönetici tarafından verilen kayıt anahtarı gerekir. |
| QR giriş onayı | `/qr-approve` | Oturumu açık kullanıcı; başka bir cihazdaki QR giriş oturumunu onaylama. |
| Genel bakış | `/dashboard` | Giriş yapan kullanıcı; role göre özet metrikler, grafikler, son kayıtlar ve hızlı erişim bağlantıları. Doktor ve hasta görünümü role göre farklılaşır. |
| Kişilik eğilimleri öz değerlendirmesi | `/personality-assessment` | Hasta, doktor, yönetici ve operatör; 250 soruluk kişisel değerlendirme ve kendi son sonucu. |
| Profil | `/profile` | Hasta ve doktor; profil güncelleme ve pasife alma. |
| Hasta ve doktorlar | `/patients`, `/doctors` | Hasta listesi doktora; doktor listesi hasta ve doktora açık. |
| Görüşmeler | `/consultations`, `/consultations/new`, `/consultations/:id` | Hasta ve doktor; liste, ajanda, planlama, durum, mesajlar ve hazırlık kontrolü. |
| Bekleme listesi | `/waitlist` | Hasta ve doktor; uygunluk, teklif ve kabul işlemleri. |
| Bakım toplantıları | `/care-conferences` | Hasta ve doktor; toplantı kayıtları, paylaşım izni, notlar, kararlar ve görevler. |
| Bakım planları | `/care-plans` | Hasta ve doktor; planlar, hedef ilerlemesi ve doktor değerlendirmeleri. |
| Takip görevleri | `/care-tasks` | Hasta ve doktor; özet, durum/tarih/hasta/toplantı filtreleri, ayrıntı, düzenleme, yeniden atama ve durum işlemleri. |
| Acil durum | `/emergency` | Hasta, doktor ve operatör; uygulama içi kayıt ve filo işlemleri. **112 bağlantısı değildir.** |
| Cihazlar ve IoT | `/devices`, `/iot-devices` | Hasta ve doktor; cihaz listesi, IoT cihaz ve ölçüm işlemleri. |
| Sağlık kayıtları | `/measurements`, `/prescriptions`, `/reports`, `/analyses` | Hasta ve doktor; listeler, yetkiye bağlı kayıt ve blok zinciri işlemleri. |
| İlaç kullanım günlüğü | `/medication-adherence` | Hasta kendi doz olaylarını kaydeder/düzenler; aktif reçetelerde son kullanım tarihi ve kalan gün gösterilir. Son kullanım tarihine 14 gün kala uygulama içi bildirim oluşturulur ve tercihler açıksa e-posta/SMS gönderilir. Doktor yetkili hastaların kayıtlarını görüntüler. Kayıt yokluğu dozun atlandığı anlamına gelmez. |
| Ölçüm analizi | `/measurement-insights` | Hasta ve yetkili doktor; ölçüm eğilimleri, özetler ve dönem karşılaştırması. |
| Hasta ölçüm araçları | `/patients/:id` (Ek analizler) | Yetkili hasta profili; kişisel baz çizgisi, veri sürekliliği/tutarlılığı, cihazlar arası karşılaştırma ve FHIR R4 dışa aktarımı. |
| DICOM | `/dicom` | Hasta ve doktor; dosya ve üst veri işlemleri, görüntüleyici değil. |
| Radyoloji | `/radiology` | Hasta ve doktor; radyoloji istekleri, raporlar ve rolüne uygun işlemler. |
| Bildirimler | `/notifications` | Hasta ve doktor; gelen kutusu ve bildirim tercihleri. |
| Belirtiler | `/symptoms` | Hasta; kayıt, epizot ayrıntıları, dönem özetleri, görüşme hazırlığı ve isteğe bağlı öz-bildirim rutin özeti. Erişim yalnızca hasta rolüne açıktır; API hataları HTTP durumuna göre gösterilir. |
| Rapor açıklaması | `/reports` | Hasta yalnızca rapor yazarı doktorun onayladığı güncel sade açıklamayı görür; doktor taslak oluşturup onaylar. |
| Acil durum devir bilgisi | `/emergency`, `/emergency/handoff` | Hasta açık onayla 1–10 dakika geçerli tek kullanımlık belirteç üretir; alıcı belirteci yalnızca HTTPS üzerinden bu sayfada kullanır. |
| Kişisel veriler | `/privacy` | Hasta ve doktor; JSON ham veri, PDF okunabilir rapor ve Word DOCX indirme; kişisel veri başvuruları. PDF/DOCX biçimlendirmesi tarayıcıda yapılır. |
| Ürünler | `/products` | Giriş yapan kullanıcı; ürün ve stok yönetimi. |
| Abonelik | `/subscriptions`, `/subscriptions/success`, `/subscriptions/failure` | Hasta ve doktor; abonelik ve ödeme dönüşü. |
| Sayfa bulunamadı | `/not-found` | Bilinmeyen adresler bu sayfaya yönlendirilir. |

Ön yüz rotaları oturum açmadan erişilebilir. Tablodaki roller, ilgili işlemlerin amaçlanan kullanıcılarını belirtir; gerçek veri ve işlemlerde yetki kontrolünü sunucu yapar ve giriş gerekebilir. Bazı ekran kontrolleri oturumdaki role göre gösterilir. Sayfaların varlığı, bütün sunucu uç noktalarının veya harici entegrasyonların tamamlandığı anlamına gelmez.

Üst menüdeki TR/EN seçicisi uygulamanın tüm sayfalarında Türkçe ve İngilizce arayüz arasında geçiş yapar; dil Türkçe başlar ve seçilen dil tarayıcıda saklanır. Aynı menüden açık/koyu tema da değiştirilebilir. Tarayıcı saklamayı engellerse seçim mevcut sayfa oturumu boyunca geçerli kalır ve kullanıcıya uyarı gösterilir.

### Kişilik eğilimleri öz değerlendirmesi

Genel bakıştaki **Kişilik eğilimleri testi** bağlantısı, günlük eğilimleri keşfetmeye yönelik özgün 250 soruluk forma açılır. Sorular 10'ar adetlik 25 sayfada gösterilir; kullanıcı sayfalar arasında gezebilir ve ilerlemesini takip edebilir. Tüm sorular yanıtlandığında beş eğilim için kişisel sonuç özeti görüntülenir. Yanıtlar ve sonuçlar hesaba kaydedilir; kullanıcı kendi son sonucunu görebilir ve testi yeniden çözebilir. Gerçek kullanıcı hesabıyla giriş gereklidir.

Değerlendirme beş faktör yaklaşımından yararlanır; resmî NEO-PI-R envanteri veya doğrulanmış bir klinik tanı testi değildir. API uçları ve ayrıntılar için [proje rehberine](../../README.md#kişilik-eğilimleri-öz-değerlendirmesi) bakın.

Kayıt listelerindeki arama, seçili metin alanlarında Türkçe büyük/küçük harf ayrımı yapmadan çalışır. İstemcide yüklenen listeler genellikle 10'ar, acil durumun işlem ve konum geçmişi ise 5'er kayıtla sayfalanır. Sunucudan zaten sayfalı gelen mesajlar, belirtiler, bildirimler ve görevlerde arama yalnızca görüntülenen sayfayı kapsar; diğer sonuçlar için sayfa değiştirilmelidir. Açılır seçimler sayfalanmaz.

Hasta ve doktorlar görüşme bekleme listesini de kullanabilir: hasta uygunluk aralığıyla listeye katılır, doktor saat teklif eder ve hasta teklifi kabul ederek görüşme oluşturabilir veya kaydını iptal edebilir.

Bakım planlarında hasta kendi planlarını, doktor ise erişebildiği hastaların planlarını görüntüler. Plan sahibi doktor plan ve hedefleri yönetebilir, değerlendirme kaydedebilir; hasta ve yetkili doktor hedef ilerlemesini güncelleyebilir. Plan listesi sunucuda sayfalanır ve arama yalnızca yüklenen sayfayı kapsar; hedef ve değerlendirme listeleri istemcide sayfalanır. Planlar tıbbi değerlendirmenin yerine geçmez.

Ölçüm analizi en fazla 90 günlük dönemleri, günlük/haftalık/aylık eğilimleri, takvimi, cihazları ve seçilen türün ayrıntılarını gösterir. Sonuçlar tıbbi yorum veya tanı değildir; UTC günleri yerel tarihten farklı olabilir. Sunucunun tür bazlı karşılaştırmaları farklı birimleri birleştirdiğinden birden fazla birim bulunan türlerde ayrıntı ve dönem karşılaştırması engellenir. Standart sapma en fazla 2.000 kayıt kullanır. Sayfalı ölçüm listelerinde arama yalnızca yüklenen sunucu sayfasındadır.

Dashboard özet kartları yetkili özet endpoint’inden; görev pasta grafiği ise görev durumları özet endpoint’inden beslenir. Sütun grafiği yaklaşan görüşme/toplantı adetlerini ve görev/acil durum sayılarını karşılaştırır; geciken görevler açık görevlerin alt kümesidir. Grafik değerleri bilgilendirme amaçlıdır ve ekrandaki adetlerle aynı API verisini kullanır.

İlaç kullanım günlüğü reçete edilen bir doz çizelgesi veya klinik uyum puanı oluşturmaz; yalnızca kullanıcının kaydettiği olayları sayar. Kendi kayıtlarını düzenleme ve silme işlemleri hasta hesabıyla yapılır. Belirti takvimi ve şiddet filtreleri de yalnızca öz-bildirim kayıtlarını gösterir; yüksek şiddet filtresi acil triyaj değildir. Epizot bilgileri hastanın bildirimidir; görüşme hazırlığı özetinde ölçüm/doz olaylarının zaman yakınlığı nedensellik göstermez.

Beslenme ve uyku özeti isteğe bağlıdır; kullanıcı gönderimden önce AI destekli işleme için açık onay verir. Girdi, sunucuda yapılandırılan AI hizmetine gönderilebilir. Üretilen metin tanı, diyet/tedavi önerisi veya klinik karar değildir. Tıbbi rapor açıklamasını yalnızca rapor yazarı doktor onaylayabilir; hasta taslakları ve kaynak raporla eşleşmeyen eski açıklamaları göremez.

Hasta profili ek ölçüm analizleri istatistiksel ve teknik veri denetimi sunar; bu sonuçlar klinik risk, cihaz arızası veya kalibrasyon kararı değildir. FHIR R4 dışa aktarım dosyası kişisel sağlık verisi içerir; güvenli biçimde saklanmalı ve yalnızca yetkili alıcılarla paylaşılmalıdır. Acil durum kapsülü açık hasta onayı gerektirir, 1–10 dakika içinde sona erer ve bir kez kullanılabilir. Belirteç URL'ye, loglara veya kalıcı tarayıcı depolamasına yazılmaz. Acil durum ekranı ve devir sayfası 112'yi aramaz; gerçek acillerde 112 aranmalıdır.

Kişisel veri dışa aktarımında PDF ve DOCX dosyaları, API’den alınan JSON verisinin tarayıcıda yerel olarak biçimlendirilmesiyle oluşturulur; veri başka bir dönüştürme servisine gönderilmez. PDF/Word kopyaları da JSON gibi kişisel sağlık bilgisi içerir ve güvenli saklanmalıdır.

Bildirim ekranında okunma durumu, özetler, tür/tarih/görüşme filtreleri ve filtreye göre toplu okundu işlemleri bulunur. Günlük özet 90, tarih aralığı filtresi 180 günle sınırlıdır. E-posta ve SMS tercihi teslim garantisi değildir; sunucudaki sağlayıcının ayrıca yapılandırılması gerekir.

Görüşme ajandasında yaklaşan, UTC günündeki, onayı eksik, tarih aralığındaki ve geçmiş görüşmeler ile durum özeti görüntülenebilir. Tarih aralığı yerel saatle girilir ve en fazla 90 gündür; yaklaşan ve onaysız listeler en fazla 50 kayıt gösterir. Görüşme ayrıntılarında katılım onay zamanları görüntülenebilir. Atanmış doktor hazırlık kontrolü kaydedebilir ve geçmişini görebilir. Bu kontrol hukuki onam veya klinik değerlendirmenin kanıtı değildir; işaretli maddeler doktorun beyanıdır.

Bakım toplantılarında hasta paylaşım izni yönetilir; yetkili kullanıcılar toplantı notlarını, kararları ve takip görevlerini görebilir. Doktorlar kayıt oluşturabilir, izin varsa doktor davet edebilir ve görev ekleyebilir. Bekleyen davetler liste API'sinde görünmediğinden daveti kabul etmek için güvenli yoldan edinilmiş toplantı numarası gerekir. Bu ekran görüntülü toplantı veya bildirim teslimi sağlamaz. Doktorun isteğe bağlı yapay zekâ özeti, toplantı bilgilerini ve hastanın son ölçümlerini sunucuda yapılandırılan servise gönderebilir; gerekli izinler önceden doğrulanmalıdır. Sonuç klinik karar değildir.

Hasta ve doktorlar profillerini güncelleyebilir veya pasife alabilir. Profil değişiklikleri giriş hesabı bilgilerini değiştirmez; profilin pasife alınması giriş hesabını silmez. Doktorlar yetkili oldukları klinik kayıtları düzenleyebilir. Reçete ve rapor değişiklikleri mevcut sunucu bütünlük imzasını kaldırır; bu imza resmi e-imza veya e-reçete değildir.

Acil durum ekranındaki kayıtlar uygulama içindir; resmi 112 entegrasyonu değildir. Gerçek acil durumlarda 112 aranmalıdır. Filo listesi elle yenilenir; seçili araç takibi beş saniyede bir yenilenir ve bağlantı varsa canlı konum bildirimlerini alır. Gösterilen konum eski olabilir; uçtan uca doğrulama yapılmadan gerçek acil durum operasyonlarında kullanılmamalıdır.

Acil durum servislerinde harita rotası ve tahmin işlemleri konumları sunucuda yapılandırılan harita sağlayıcısına gönderebilir; bu işlemler canlı trafik veya resmi acil araç yönlendirmesi sağlamaz. Yol mesafesi ve tahmini süre, yapılandırılmış rota servisi çalışmıyorsa gösterilmez. Konumları üçüncü taraf bir servise göndermeden önce veri paylaşımı ve gizlilik gereksinimlerini doğrulayın. Tek kullanımlık paylaşım kapsülleri için servis metotları mevcuttur. Bu belirteçler gizlidir ve URL'ye eklenmemelidir. Kapsülü elinde bulunduran kişi, kapsül geçerliyken izin verilen sağlık özetini görebilir.

Ambulansın içindeki cihazda, yetkili kullanıcı **Acil durum → ambulans → Yönet → GPS paylaşımını başlat** seçeneğiyle konum izni verir. Yeni cihaz anahtarı üretildiğinde o ambulansın önceki cihaz anahtarı geçersiz olur. Tarayıcıda sayfayı açık tutmak gerekir; telefon kilidi veya arka plana alma konum gönderimini durdurabilir. Android uygulamasında, kesin konum ve bildirim izinleriyle ön plan servisi başlar ve paylaşım sürerken bildirim görünür; servis işletim sistemi tarafından durdurulabilir ve yeniden başlatılması gerekebilir. Paylaşımı yönetim panelinden veya Android bildirimindeki **Durdur** düğmesinden durdurun. Hiçbir yöntem beş saniyede bir konum veya kesintisiz bağlantı garantilemez.

Telefon, sunucuya geçerli sertifikalı HTTPS üzerinden erişebilmelidir. Android derlemesinden önce `src/app/environments/environment.ts` içindeki `apiUrl` değerini telefonun erişebileceği HTTPS API adresine ayarlayın; `localhost` telefonun kendisidir. Gerçek GPS cihazı veya takip sistemi, cihaz anahtarıyla `PUT /api/emergency/ambulances/{id}/device-location` isteği gönderebilirse aynı API'yi kullanabilir; farklı protokoller için cihaza özgü entegrasyon gerekir. Anahtarları kod, URL veya günlüklere yazmayın. Gerçek cihaz, ağ kopması, izin reddi ve sunucu arızası testleri tamamlanmadan acil sevk için kullanmayın.

DICOM ekranı dosya yükleme/indirme ve üst veri işlemlerini sunar; görüntüleyici veya tanı aracı değildir. İsteğe bağlı üst veri yorumu için sağlık bilgileri içerebilen üst veriler sunucuda yapılandırılan yapay zekâ servisine gönderilir; piksel verisi analiz edilmez.

Radyoloji ekranında doktor istek oluşturabilir, atama yapabilir; atanan doktor rapor ve iş durumunu yönetebilir. Hasta kendi istek ve raporlarını, taslak ve ön rapor etiketleriyle görüntüler. İstek, iş listesi ve rapor listesi sunucuda en fazla 200 kayıtla sınırlıdır; arama ve sayfalama yüklenen kayıtlar üzerinde çalışır. İmzalama ve doğrulama, resmi elektronik imza veya imzalayanın kimlik doğrulaması değil, sunucu bütünlük kaydıdır. Düzeltme rapor içeriğini değiştirir ve mevcut bütünlük imzasını kaldırır. Kritik sonuç için uygulama içi onay bildirim teslimini garanti etmez; önceki onay durumu listede gösterilmez. Canlı klinik kullanım öncesinde yetkilendirme ve iş akışları uçtan uca doğrulanmalıdır.

## Son eklenen özellikler

- **İlaç reçetesi son kullanım hatırlatması:** `/medication-adherence` ekranındaki aktif reçetelerde son kullanım tarihi, kalan gün ve süresi yaklaşan reçeteler için uyarı görünür. Arka plan işleyicisi reçetenin son kullanım tarihine 14 gün kala bir bildirim oluşturur; hasta bildirim tercihlerinde e-posta veya SMS açtıysa aynı hatırlatma harici kanallarla da gönderilir. Bildirimler yaklaşık 30 dakikada bir kontrol edilerek tekrar üretilmez.
- **Kişilik eğilimleri öz değerlendirmesi (`/personality-assessment`):** Hasta, doktor, yönetici ve operatörler 250 soruluk özgün formu 10'ar soruluk sayfalarda yanıtlayıp kendi sonuç özetlerini görüntüleyebilir. Genel bakış ve Canlı Yardım'dan erişilir; resmî NEO-PI-R envanteri değildir.
- **Yapay zekâ destekli sesli ve yazılı Canlı Yardım:** Mesajınızı yazarak gönderebilir veya **Konuş** ile Türkçe ya da İngilizce konuşabilirsiniz; duyulan kelimeler gösterilir ve **Durdur** ile konuşma metne dönüştürülüp gönderilir. Genel sohbet soruları API üzerinden yerel Ollama'daki `qwen3:8b` modeline iletilir; modelin yanıtları yazılı gösterilir ve sesli yanıt açıkken uygun yerel konuşma sesiyle okunur. “Kişilik testini aç” gibi komutlar ve sayfa eşleştirmeleri yapay zekâ yerine uygulamanın kendi kurallarıyla işlenir; belirsiz komutlarda seçenek sunulur. `vosk-browser` ve uygulamayla sunulan Apache-2.0 lisanslı Türkçe/İngilizce Vosk modelleri konuşmayı tarayıcıda işler; ilk yüklemede seçilen model indirilir ve tarayıcı depolaması gerekir. Mikrofon izni ve güvenli bağlantı (veya localhost) gereklidir. Sağlık kayıtları sohbete otomatik eklenmez ve sohbet geçmişi yalnızca açık uygulama oturumunda tutulur. Model veya servis erişilemezse hata gösterilir.
- **Sürekli konuşma ve ürün oluşturma:** Canlı Yardım'da **Sürekli konuşmayı başlat** ile konuşma sonundaki duraklama algılanır; sesli yanıt bittikten sonra dinleme yeniden başlar. Bitirmek için “konuşmayı bitir” deyin veya düğmeyi kullanın. Yerel konuşma sesi ve mikrofon izni gerekir; gürültü ve konuşma tanıma hataları işlemi etkileyebilir. Oturum açıkken “yeni ürün oluştur” deyip ürün adı, fiyatı, stok miktarı ve isteğe bağlı açıklamayı sırayla söyleyin; açıklamayı atlamak için “geç” deyin. Ürünler sayfası açıksa form da doldurulur. Formda kaydedilmemiş değişiklikler varsa önce bunları kaydedin veya temizleyin. Özet okunduktan sonra yalnızca “onayla” kaydeder; “iptal” kaydetmeden vazgeçer ve formdaki değerler düzenlenebilir kalır. Sonuç doğrulanamazsa tekrar denemeden ürün listesini kontrol edin. Bu akış yalnızca ürün oluşturmayı destekler; diğer formlar, güncelleme, silme, şifre girişi ve ambulans takibi henüz sohbetten yönetilemez. Genel sohbet mesajları yukarıda belirtildiği gibi API'ye gönderilebildiğinden sohbete şifre veya kayıt anahtarı söylemeyin.
- Sesli istekte soru sorulmamışsa ve yalnızca bir sayfa eşleşiyorsa sayfa doğrudan açılır; tek komut modunda sohbet penceresi gizlenir, sürekli konuşmada açık kalır. Dinleme sırasında **Mikrofon seviyesi** göstergesi konuşmayla hareket etmiyorsa tarayıcıda seçili mikrofonu ve mikrofon izinlerini kontrol edin; ses algılandığı hâlde sözcükler anlaşılmıyorsa TR/EN seçiminin konuşulan dille eşleştiğinden emin olun. Dinleme iki dakika sonunda gönderim yapılmadan durdurulur.
- **Geliştirmede Docker yapay zekâsı:** Bu bilgisayardaki `teletip-local-ai` konteyneri, mevcut yerel modelleri salt okunur kullanır ve yalnızca `127.0.0.1:11435` adresinde dinler. Docker Desktop açıldıktan sonra `docker start teletip-local-ai` ile başlatılabilir; geliştirme API'si bu adrese bağlanır. Farklı kurulumlarda API'nin `Ollama:BaseUrl` ayarı erişilebilir bir loopback adresi olmalıdır; konteyner içindeki `localhost` sunucu bilgisayarın localhost adresi değildir. `qwen3:8b` modeli ve yeterli bellek gerekir.
- **Bakım Toplantılarında WebRTC Görüntülü Görüşme (`/care-conferences`):** Toplantı ayrıntısındaki **Görüntülü toplantıya katıl** düğmesiyle hasta, kurucu doktor ve daveti kabul eden doktorlar gerçek WebRTC ile çok katılımcılı görüntülü toplantıya katılır (`CareConferenceVideoComponent`, `/hubs/care-conference`). Katılımcı sayısı sınırlanmaz; medya doğrudan katılımcılar arasında akar (mesh). Mikrofon/kamera aç-kapa ve ayrılma düğmeleri, izin ve bağlantı hataları için açıklayıcı mesajlar bulunur; tamamlanmış veya iptal edilmiş toplantılara katılınamaz. Kamera için HTTPS (localhost hariç) gerekir.
- **Toplantı Bildirimleri:** Doktor daveti ve toplantı başlangıcında hasta için bildirim kaydı oluşur ve bildirimler ekranında görünür; başlangıç bildirimi durum değişikliğiyle birlikte saklanır. Push/e-posta gibi dış kanalların teslimi sağlayıcıya bağlıdır.
- **Cihazlar Tek Sayfada (`/iot-devices`):** Eski "Cihazlar" ve "IoT cihazlarını yönet" ekranları birleştirildi; `/devices` adresi otomatik olarak `/iot-devices` sayfasına yönlenir. Cihaz **ekleme ve düzenleme** modal pencerede yapılır, **silme** onay penceresiyle istenir; üçü de `/api/iot/devices` uçlarına bağlıdır. Cihaz seçilince ölçümleri listelenir ve yeni ölçüm eklenebilir. Hızlı erişimde tek "Cihazlar" bağlantısı bulunur ve "Doktorlar" bağlantısı yinelenmez.
- **SaaS / Çok Kiracılı Yapı:** Her kurum (kiracı) kendi izole veri alanına sahiptir. `/register-clinic` ile kurum + ilk yönetici oluşturulur (ücretsiz plan); girişte isteğe bağlı "Kurum kodu" alanı kullanılır (boşsa varsayılan kurum). `/tenant` sayfası kullanım özeti, plan karşılaştırması, marka ayarları (ad, renk, https logo), plan değişimi ve doktor/operatör kayıt anahtarı yönetimini içerir. Planlar: Ücretsiz (2 doktor/25 hasta/5 cihaz), Başlangıç (10/250/50), Profesyonel (sınırsız); kota aşımında API 402 döner. Askıdaki kurum girişi reddedilir. Plan değişikliğini yönetici uygular; mevcut kullanım seçilen planın kotasını aşarsa değişiklik reddedilir. Bu işlem için ödeme sağlayıcısı henüz bağlı değildir.
- **Cihaz ve Ölçüm API Düzeltmeleri:** Ölçüm ekleme/listeleme 500 hatası (kayıt tipi doğrulama özniteliği `[property:]` → `[param:]`; acil durum kapsül istekleri dahil) giderildi. Veritabanı SQL Server 2008 R2 olduğundan `OFFSET/FETCH` yerine `TOP` ile sayfalama kullanılır. Aynı seri numaralı cihaz artık 500 yerine 409 döner; yönetici tüm cihazları listeleyebilir.
- **Hasta, Doktor ve Operatör Hesabı Kaydı (`/register`):** Hesap türü kartlarından rol seçilir ve ilgili kayıt alanları gösterilir. Telefon numarası tüm roller için zorunludur; 7–15 rakam ve telefon biçimi kontrol edilir. Hasta kaydında doğum tarihi; doktor kaydında uzmanlık, diploma/lisans numarası ve yönetici kayıt anahtarı; operatörde operatör kayıt anahtarı gerekir. Kayıt başarılı olduğunda oturum otomatik açılır; hazır hesap/parola oluşturulmaz.
- **Kayıt Formu Doğrulamaları:** Zorunlu alanlar, e-posta biçimi, 12–128 karakterlik parola, telefon biçimi/uzunluğu ve role özel alanlar ipuçları ve alan altı hata mesajlarıyla doğrulanır. Gelecek doğum tarihi seçilemez; geçersiz form gönderilmez ve alanlar erişilebilir doğrulama durumlarıyla işaretlenir. Web API de telefon numarasını yeniden doğrular.
- **Giriş ve Kayıt Arayüzü:** `/login` ekranı mobil uyumlu iki bölümlü tanıtım ve giriş tasarımına sahiptir; `/register` formu rol seçimini öne çıkaran, mobilde tek sütuna geçen bir kart düzeni kullanır. Girişte e-posta/şifre ve QR seçenekleri korunur. “Henüz hesabınız yok mu? Hasta, doktor ve operatör hesabı oluşturun” bağlantısı `/register` rotasına gider.
- **Türkçe ve İngilizce Arayüz:** TR/EN dil seçicisi üst menüde, koyu tema düğmesinin solunda görünür ve uygulamanın tüm sayfalarında kullanılabilir. Dil tercihi tarayıcıda kalıcı saklanır; sayfa dili ve hata bildirimleri de seçilen dile göre güncellenir.
- **Role Göre Dashboard Tasarımı:** Hasta ve doktor panelinde role uygun karşılama alanı, ikonlu özet kartları, iş yükü sütun grafiği, görev durumu pasta grafiği ve hızlı erişim bağlantıları bulunur. Operatör paneli acil durum ve operasyon araçlarına odaklanır; mevcut özetler giriş yapan kullanıcının yetkili API verilerinden beslenir.
- **QR Kod ile Giriş (`/login`, `/qr-approve`):** Giriş ekranında **QR Kod ile Giriş** sekmesi seçildiğinde sunucuda 2 dakikalık tek kullanımlık QR oturumu (`POST /api/auth/qr-session`) başlatılır ve `qrcode` paketiyle geniş kenar boşluklu QR görseli üretilir. Ekranda canlı geri sayım ve onay durumu gösterilir; oturumu açık olan başka bir cihazdan `/qr-approve` bağlantısı onaylandığında (`POST /api/auth/qr-session/{sessionId}/approve`) giriş ekranı otomatik olarak oturum açar. Sunucuya ulaşılamama, zaman aşımı ve QR oluşturma hataları ekranda açıklanır. Telefonla okutma için geliştirme sunucusunu bilgisayarın yerel ağ adresinden açın; `localhost` ve `127.0.0.1` diğer cihazlarda çalışmaz.
- **Canlı Yardım Sohbet Robotu (`LiveSupportChatComponent`):** Uygulamanın sağ alt köşesindeki **Canlı Yardım** düğmesiyle açılan, üst başlığından sürüklenebilen ve genişletilebilen, ihtiyaç duyulduğunda yüklenen destek penceresi. Kategori sekmeleri (`Görüşme`, `Sağlık & Ölçüm`, `Görüntüleme`, `Acil & Destek`, `Hesap & Plan`), hızlı sorular ve anahtar kelime eşleştirme ile kullanıcıyı ilgili Angular sayfasına yönlendirir. Kişilik eğilimleri testine hızlı sorudan veya **Sağlık & Ölçüm** kategorisinden ulaşılabilir; sohbet sonuçları paylaşmaz.
- **Takip Görevleri ve Abonelik İyileştirmeleri:** `/care-tasks` sayfası `care-action-items` API grubundaki tüm liste, filtre, özet, düzenleme ve yeniden atama uçlarına bağlanmıştır. `/subscriptions` sayfası durum rozetli özet kartı, fiyatlandırma tablosu ve 2 sütunlu fatura formuyla yenilenmiştir (yıllık plan `2.600 TRY`).
- **Ortak Hata ve Tekrar Dene Tasarımı:** Tüm `[role="alert"]` hata kutuları ve içindeki **Tekrar dene** düğmeleri açık/koyu tema uyumlu renkler ve yenileme ikonuyla ortak CSS üzerinden biçimlendirilmiştir.
- **Kişisel Veri Dışa Aktarma:** `/privacy` ekranından JSON ham veri, PDF okunabilir rapor ve Word DOCX kopyası indirilebilir. PDF/DOCX oluşturma tarayıcıda yapılır; kişisel veri üçüncü taraf bir dönüştürme servisine gönderilmez.
- **Belirti Sayfası Hata ve Erişim Akışı:** `/symptoms` yalnızca hasta rolünde API çağrısı yapar. Bağlantı, oturum, yetki ve istek hataları için uygun açıklama ve tekrar deneme gösterilir; ayrıntılı araçlar daraltılabilir bölümlerdedir.
- **Dashboard İstatistikleri ve Grafikler:** Özet kartlarına hasta, yaklaşan görüşme/toplantı, açık/geciken görev ve aktif acil durum adetleri eklendi. Sütun grafik iş yükünü, pasta grafik görev durumlarının sayısını ve yüzdesini; son görev/toplantı listeleri ise ilgili dashboard API yanıtını gösterir.
- **Ortak Türkçe Takvim Seçici (`CalendarOverlayComponent`):** Uygulamadaki tüm `date` ve `datetime-local` tarih/saat alanlarına tıklandığında ay/yıl seçimi, saat-dakika seçici, **Bugün** ve **Temizle** butonlarıyla ortak Türkçe takvim penceresi açılır.
- **Canlı Ambulans Takibi ve Rota Haritası (`/emergency`):** Atanan ambulanslar ve filo araçları için rota haritası, konum güncellemeleri, **Olaya ata** / **Takip et** işlemleri ve ambulans takip demosu bulunur. Seçili araç beş saniyede bir yenilenir ve bağlantı varsa `/hubs/emergency` üzerinden canlı konum bildirimlerini alır. Yol mesafesi ve tahmini süre, rota servisi çalıştığında gösterilir.
- **İlk Yönetici Kullanıcısı (Sunucu Ara Katmanı):** Veritabanında hiç kullanıcı yokken `InitialAdminSeedMiddleware` ilk açılışta tüm yetkilere (`Admin` rolü — Doktor, Hasta ve Operatör yetkileri) sahip varsayılan hesabı parola karma değeriyle oluşturur:
  - **E-posta (Kullanıcı adı):** `admin@teletip.local`
  - **Şifre:** `Alican123.`

- **Saat Uygulaması – Backend Bağlantısı:** `mobile/TeleTipWatch` Wear OS uygulaması TeleTip hesabıyla giriş yapar (`/api/auth/login`, şifre en az 12 karakter), saati cihaz olarak kaydeder (`/api/iot/devices`, ekrandaki **Cihaz kayıt kimliği**) ve hem canlı nabız/adım hem Health Connect ölçümlerini `/api/iot/devices/{id}/measurements` ile REST üzerinden gönderir. Giriş yapılmadıysa eski MQTT yoluna döner. Saat, **hasta (`Patient`) hesabıyla** giriş yapar; yerel test hesabı: e-posta `watch1542526593@test.local`, şifre `WatchTest!2345` (yalnızca geliştirme; üretimde kullanmayın). MQTT adresi yalnızca giriş yapmadan kullanılan eski yol içindir: emülatörde `tcp://10.0.2.2:1883`, gerçek saatte `tcp://<bilgisayarın LAN IP'si>:1883` (`127.0.0.1`/`localhost` yazmayın); broker ayarı backend `appsettings.json` → `Mqtt` ve `docker-compose.yml` (Mosquitto, port 1883) içindedir. Emülatörde sunucu adresi `http://10.0.2.2:5270`'tir; debug derlemede `adb` extra'larıyla (`debug_email`, `debug_password`) otomatik giriş ve kayıt yapılabilir. Kayıtlı cihazlar web arayüzündeki cihaz yönetiminde de görünür. Video/telefon eşlik modülü kaldırıldı, arayüz yenilendi; uygulama Ali Can YÜCEL tarafından yazılmıştır.


- **Kamerayla el hareketiyle çıkış:** Gerçek oturum açıkken kamera izni verildiğinde, kameraya başparmak aşağı (dislike) işaretini en az 0,7 saniye göstermek veya eli belirgin biçimde aşağı indirmek oturumu kapatır ve giriş ekranına yönlendirir. Kamera ekrandaki düğmeyle durdurulup yeniden başlatılabilir; normal **Çıkış** düğmesi de kullanılabilir. Görüntü cihazda işlenir; hareket tanıma modeli Google'dan indirilir. Kamera erişimi için HTTPS veya localhost gerekir.

## Bağımlılıklar ve API

Angular 22 ile `ngx-toastr` 20'nin eş bağımlılığı resmen uyumlu değildir. Bu nedenle paketleri aşağıdaki komutla yükleyin; bağımlılık değişikliklerinde uyumluluğu tekrar doğrulayın:

```powershell
npm ci --legacy-peer-deps
```

Angular API adresi üretim ortamında (`src/app/environments/environment.ts`) `https://localhost:7139/api`, yerel geliştirme ortamında (`src/app/environments/environment.development.ts`) ise göreli `/api` olarak ayarlanmıştır. `ng serve`, `/api` ve WebSocket destekli `/hubs` isteklerini `proxy.conf.json` üzerinden `http://localhost:5270` adresindeki yerel Web API'ye aktarır. Geliştirme ortamında HTTP'den HTTPS'e yönlendirme yapılmaz; böylece tarayıcı yönlendirme sırasında kimlik doğrulama başlığını kaybetmez. Üretim ortamında HTTPS yönlendirmesi etkin kalır.

Yerel Web API'yi Angular proje klasöründen başlatmak için:

```powershell
dotnet run --project ..\TeleTip.WebAPI\TeleTip.WebAPI.csproj --no-launch-profile --urls http://localhost:5270
```

Telefonla QR girişini aynı güvenilir Wi-Fi ağı üzerinden denemek için API'yi yukarıdaki komutla başlatın ve Angular klasöründe `npm run start:lan` çalıştırın. Bilgisayarın yerel ağ IP adresini kullanarak hem bilgisayarda hem telefonda `http://<bilgisayarın-LAN-IP>:4200` adresini açın. QR kod bu adresi kullanır; `localhost`/`127.0.0.1` kullanmayın. `start:lan` geliştirme sunucusunu yerel ağ arayüzlerinde dinletir; yalnızca güvendiğiniz ağlarda kullanın, internete açık sunucu olarak çalıştırmayın.

Dashboard API özeti ve kişisel veri işlemleri için SQL Server erişilebilir olmalıdır. Redis ve RabbitMQ çalışmıyorsa `/health` yanıtı sağlıksız olabilir ve bunlara bağlı önbellek/mesajlaşma özellikleri kullanılamaz. HTTPS/üretim ortamında API adresini, geliştirme sertifikasını ve CORS izinlerini ortama göre ayrıca yapılandırın.

Görüşme sohbetinde canlı güncellemeler için `/hubs/consultation` SignalR bağlantısı kullanılır; `/hubs` için vekil sunucu hedefi API adresinden bağımsızdır ve canlı sohbet sunucusuna göre ayarlanmalıdır. Canlı bağlantı yoksa sohbet geçmişi elle yenilenebilir ve mesajlar HTTP üzerinden gönderilir. Sunucu ortamında `/hubs` için WebSocket destekli vekil sunucu gerekir.

Hasta ve doktorlar IoT cihazlarını ve cihaz ölçümlerini yönetebilir. Doktorlar ölçüm, reçete, rapor ve analiz listelerinde ilgili kaydın blok zinciri kaydını görüntüleyebilir, özetini kaydedebilir veya kaydı iptal edebilir. Zincir kaydını görüntülemek tek başına güncel sağlık kaydının bütünlüğünü doğrulamaz. Blok zinciri işlemleri yapılandırılmış ve erişilebilir bir sunucu entegrasyonu gerektirir.

`/devices` sayfasında yetkili hasta ve doktorlar TeleCare cihaz kayıtlarını düzenleyebilir veya arşivleyebilir. Arşivleme cihazı fiziksel olarak kapatmaz ve veri gönderimini durdurduğunu garanti etmez. `/iot-devices` sayfası ayrı IoT uç noktalarını kullanır.

## Android uygulaması (Capacitor)

Capacitor Android uygulaması aynı Angular arayüzünü, rotalarını ve `src/app/services` altındaki API servislerini kullanır; bunlar Android projesine web uygulaması paketi olarak dahil edilir. Geliştirme sırasında değişiklikleri Android projesine aktarmak ve APK üretmek için Angular klasöründe:

```powershell
$env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
$env:ANDROID_SDK_ROOT = $env:ANDROID_HOME
npm run android:apk
```

Hata ayıklama APK'sı `android/app/build/outputs/apk/debug/app-debug.apk` konumunda oluşturulur. Android Studio'da açmak için `npx cap open android` komutunu kullanın.

Sunucu henüz hazır değilse uygulamanın arayüzü açılır; giriş, API ve canlı güncelleme servisleri çalışır durumda bir sunucu gerektirir. Sunucu kullanıma açıldığında `src/app/environments/environment.ts` içindeki `apiUrl` değerini telefonun erişebileceği HTTPS API adresine güncelleyin (`https://localhost:7139/api` telefonun kendisini gösterir), ardından APK'yı yeniden oluşturun. HTTP servisleri Capacitor'un yerel HTTP desteğini kullanır; SignalR canlı bağlantıları aynı API sunucusunun `/hubs` uçlarına bağlanır. Canlı SignalR kullanımı için sunucunun HTTPS/WebSocket erişimi de açık olmalıdır.

## Docker

Bu klasörde `docker compose up --build` komutu Angular uygulamasını `http://localhost:4200` adresinde sunar. Konteyner yalnızca ön yüzü çalıştırır; sunucu ayrıca çalışıyor olmalıdır. Angular API istekleri varsayılan olarak tarayıcıdan doğrudan `https://localhost:7139/api` adresine gider; `localhost` tarayıcının çalıştığı makineyi ifade eder. Docker API'sine veya uzak bir sunucuya erişmek için derlemeden önce ortam adresini ve sunucu CORS ayarlarını uygun şekilde değiştirin.

Nginx üzerinden yönlendirilen `/hubs` istekleri için konteyner içinden erişilebilen adresi `API_UPSTREAM` ile belirtin. Örneğin Windows PowerShell'de yerel `5270` portu için:

```powershell
$env:API_UPSTREAM = "http://host.docker.internal:5270"
docker compose up --build
```

Adresin sonunda `/` veya `/api` bulunmamalıdır. Bu ayar, ortam dosyasındaki doğrudan API adresini değiştirmez. Linux'ta `host-gateway` ana makineye erişim sağlar; sunucu yalnızca `127.0.0.1` üzerinde dinliyorsa konteynerden erişilemeyebilir. Ortamınıza uygun bir dinleme adresi veya ortak Docker ağı kullanın. Compose varsayılan olarak ön yüzü yalnızca yerel makineye açar. Nginx Angular rotalarını `index.html` dosyasına yönlendirir.

Abonelik ödemesi Iyzico üzerinde tamamlanır; arayüz kart bilgisi toplamaz. Sunucunun Iyzico geri çağrı adresi sağlayıcı tarafından erişilebilir olmalı ve `SuccessRedirectUrl` / `FailureRedirectUrl` değerleri Angular uygulamasındaki `/subscriptions/success` ve `/subscriptions/failure` yollarına yönlendirmelidir. Sunucu ve ön yüz farklı kaynak adreslerindeyse varsayılan göreli yönlendirmeler ön yüze değil sunucu kaynağına gider; ortam için tam ön yüz URL'lerini yapılandırın. Dönüş URL'si ödeme kanıtı değildir: arayüz gerçek durumu `current` uç noktasından okur. Canlıya almadan önce sağlayıcının test ortamında uçtan uca doğrulayın.

Oturum belirteci sekme boyunca `sessionStorage` içinde tutulur; bu yaklaşım XSS riskine karşı koruma sağlamaz. JWT çözümleme yalnızca istemci tarafında sürenin kontrolü içindir; yetkilendirme sunucu tarafından yapılır.

Bu proje [Angular CLI](https://github.com/angular/angular-cli) 22.3.0 sürümü kullanılarak oluşturulmuştur.

## Kubernetes

Angular arayüzü ve API için [Kubernetes manifestleri](../../deploy/kubernetes/) hazırlanmıştır. SQL Server, Redis, RabbitMQ, TLS kullanan MQTT ve TURN servisleri harici olarak sağlanmalıdır.

Arayüz imajını oluşturmadan önce `src/app/environments/environment.ts` içindeki `apiUrl` değerini `/api` olarak ayarlayın. Böylece API istekleri aynı kaynak üzerinden Nginx'e gider; varsayılan `https://localhost:7139/api` tarayıcının çalıştığı makineyi gösterir. `API_UPSTREAM` tek başına bu adresi değiştirmez.

İmajlar, bağlantılar ve Kubernetes Secret'ları hazırlandıktan sonra proje klasöründen:

```powershell
Set-Location ..\..
kubectl apply -f deploy\kubernetes\namespace.yaml
kubectl apply -f deploy\kubernetes\
kubectl get pods,services,pvc -n teletip
kubectl port-forward -n teletip service/teletip-web 8080:80
```

Port yönlendirmesiyle arayüz `http://localhost:8080` adresinden açılabilir. Dış erişim için ayrıca TLS'li Ingress veya yük dengeleyici gerekir. İmaj oluşturma, Secret ve DICOM depolaması ayarları için [Kubernetes kurulum rehberine](../../deploy/kubernetes/README.md) bakın. Dağıtım çalışan bir kümede henüz doğrulanmamıştır.

## Geliştirme sunucusu

Yerel geliştirme sunucusunda giriş ekranında ayrı bir **Yerel Geliştirme** paneli olarak sunulan **Doktor arayüzünü demo olarak aç** seçeneğiyle hesap oluşturmadan arayüz gezilebilir. Demo yalnızca `localhost` / `127.0.0.1` üzerinde ve geliştirme derlemesinde açılır; gerçek oturum oluşturmaz, veriler yüklenmez, API ve SignalR işlemleri engellenir. Üretim derlemesinde demo kapalıdır. Demo gerçek sağlık hizmeti veya yetkilendirme testi değildir.

Yerel geliştirme sunucusunu başlatmak için:

```bash
ng serve
```

Sunucu çalışmaya başladığında tarayıcınızda `http://localhost:4200/` adresini açın. Kaynak dosyaları değiştirdiğinizde uygulama otomatik olarak yeniden yüklenir.

## Kod iskeleti oluşturma

Angular CLI kod iskeleti oluşturma araçları içerir. Yeni bir bileşen oluşturmak için:

```bash
ng generate component component-name
```

Kullanılabilir şablonların (bileşenler, yönergeler veya dönüşüm araçları gibi) tam listesini görmek için:

```bash
ng generate --help
```

## Derleme

Projeyi derlemek için:

```bash
ng build
```

Bu komut projeyi derler ve derleme çıktılarını `dist/` klasörüne kaydeder. Üretim derlemesi varsayılan olarak uygulamayı performans ve hız için iyileştirir.

## Birim testlerini çalıştırma

[Vitest](https://vitest.dev/) test çalıştırıcısıyla birim testlerini çalıştırmak için:

```bash
ng test
```

### Test coverage kalitesi

Coverage için `@vitest/coverage-v8` geliştirme bağımlılığı kullanılır:

```bash
npm test -- --watch=false --coverage
```

Son ölçüm (61 test dosyası, 136 test, hepsi geçti):

| Metrik | Yüzde |
| --- | --- |
| Satır (Lines) | %56,09 (4139/7378) |
| İfade (Statements) | %46,18 (6653/14406) |
| Dal (Branches) | %40,22 (2212/5499) |
| Fonksiyon (Functions) | %36 |

Bu oranlar mevcut durumdur; bileşen şablonlarının ve yeni ekranların (ör. bakım toplantısı görüntülü görüşmesi) birçoğu henüz birim testiyle kapsanmaz, bu yüzden kapsam artırılmalıdır. Ayrıntılı HTML rapor `coverage/TeleTip.Angular/index.html` dosyasına yazılır (`coverage/` klasörü git'e eklenmez); tarayıcıda açarak dosya ve satır bazında kapsamı inceleyebilirsiniz.

#### Ayrıntılı rapor özeti (ifade kapsamı, alan bazında)

- **HTML rapor yolu:** Rapor `coverage/TeleTip.Angular/index.html` dosyasına yazılır; `coverage/` klasörü git'e eklenmez.
- **Alan bazlı özet:** Aşağıdaki tablo, raporun ifade (statement) kapsamından (`coverage-final.json`) hazırlanmıştır. Örneğin `services/` %83,4, `interceptors/` %96,7; `pipe/`, `i18n/en/` ve `environments/` %100.
- **En düşük kapsamlı ekranlar:** En düşük 10 bileşen öncelikli test adayı olarak listelenmiştir. En düşükler `login` %2,3, `dicom` %4,3 ve `consultation-video` %4,5.
- Yeni test eklendiğinde bu tabloların yeniden ölçülüp elle güncellenmesi gerekir.

| Alan | Kapsam |
| --- | --- |
| `services/` (29 dosya) | %83,4 |
| `interceptors/` | %96,7 |
| `pipe/`, `i18n/en/`, `environments/` | %100 |
| Dashboard, acil durum ekranları (`emergency*`) | %62–85 |
| Kayıt (`register`), bakım toplantıları (`care-conferences`) | %76 / %45 |
| Bildirimler, IoT cihazları, bakım planları/görevleri | %41–50 |

En düşük kapsamlı ekranlar (öncelikli test adayları):

| Bileşen | Kapsam |
| --- | --- |
| `consultation-video` | %4,5 |
| `dicom` | %4,3 |
| `consultation-create` | %5,9 |
| `login` | %2,3 |
| `profile` | %3,7 |
| `blockchain-record` | %7,1 |
| `symptoms` | %11,3 |
| `consultation-detail` | %14,0 |
| `calendar-overlay` | %15,2 |
| `medication-adherence` | %17,4 |

## Uçtan uca testleri çalıştırma

Uçtan uca test için:

```bash
ng e2e
```

Angular CLI varsayılan olarak bir uçtan uca test çerçevesiyle birlikte gelmez. İhtiyaçlarınıza uygun bir çerçeve seçebilirsiniz.

## Ek kaynaklar

Angular CLI kullanımı ve ayrıntılı komutlar hakkında daha fazla bilgi için [Angular CLI genel bakış ve komut başvurusu](https://angular.dev/tools/cli) sayfasını ziyaret edin.
