## Kişilik eğilimleri öz değerlendirmesi

TeleTip, beş faktör yaklaşımından yararlanan 250 soruluk özgün bir kişilik öz değerlendirmesi sunar. Hasta, doktor, yönetici ve operatörler genel bakış ekranından teste ulaşabilir; yanıtlarını tamamladıktan sonra kişisel sonuç özetlerini görebilirler.

Sorular 10'ar adetlik sayfalarda gösterilir. Değerlendirme, resmî NEO-PI-R envanteri veya klinik tanı testi değildir. Kullanım ve API ayrıntıları için [proje rehberine](TeleTip/README.md#kişilik-eğilimleri-öz-değerlendirmesi) bakın.

## Son eklenen özellikler

- **Akıllı Profil:** Profil sayfasında kimlik belgesi OCR, Mediapipe yüz/duygu tahmini, biyometrik fotoğraf yükleme ve cihazdan yakalama, karbon ayak izi tahmini ve kayıt yönetimi bulunur.
- **Görsel saklama ve gizlilik:** Kullanıcı ayrı ve açık onay verdiğinde kimlik görseli ile biyometrik fotoğraf API’ye aktarılır; ASP.NET Data Protection ile şifrelenerek tenant kapsamlı veritabanında en fazla 90 gün tutulur ve saatlik temizlik görevi süresi dolan görselleri siler. Profil kaydını silmek görselleri hemen temizler. Yüz/duygu analizi cihazda kalır; T.C. kimlik numarası API’ye gönderilmez. Üretimde Data Protection anahtar halkası kalıcı ve erişimi kısıtlanmış depoda tutulmalıdır.
- **Erişilebilirlik paneli:** Canlı Yardım’ın solundaki erişilebilirlik düğmesi görme/bilişsel profillerini, görünüm boyutunu, yüksek kontrastı, monokrom görünümü ve metin büyütücüyü sunar.
- Canlı Yardım'a kişilik değerlendirmesi için hızlı erişim ve arama eklendi.
- Canlı Yardım, Türkçe ve İngilizce sesli komutları ve yazılı mesajları işler; genel sohbet sorularına yerel Ollama yapay zekâsıyla yanıt verir. Yanıtlar uygun yerel konuşma sesiyle de okunabilir. Sayfa yönlendirmeleri uygulamanın kendi kurallarıyla yapılır. Mikrofon izni ve Docker kurulumu için [Angular rehberine](TeleTip/src/TeleTip.Angular/README.md#son-eklenen-özellikler) bakın.

## Kubernetes ile dağıtım

Angular arayüzü ve .NET API için Kubernetes manifestleri [TeleTip/deploy/kubernetes](TeleTip/deploy/kubernetes/) klasöründedir. SQL Server, Redis, RabbitMQ, TLS kullanan MQTT ve TURN servisleri harici olarak sağlanmalıdır.

Arayüzün varsayılan API adresi `https://localhost:7139/api` olduğundan, imajı oluşturmadan önce `TeleTip/src/TeleTip.Angular/src/app/environments/environment.ts` içindeki `apiUrl` değerini aynı kaynak üzerinden Nginx'e yönlendirmek için `/api` olarak ayarlayın. `API_UPSTREAM` tek başına bu adresi değiştirmez.

İmaj hazırlama, Secret ve kalıcı DICOM depolaması ayarları ile dağıtım komutları için [Kubernetes kurulum rehberine](TeleTip/deploy/kubernetes/README.md) bakın. Manifestler bu ortamda çalışan bir kümede doğrulanmamıştır; canlı kullanım öncesinde TLS ve diğer güvenlik ayarları tamamlanmalıdır.

<img width="792" height="847" alt="image" src="https://github.com/user-attachments/assets/b9cba7a0-d9b4-4b04-bbaf-a4707969249c" />
<img width="680" height="825" alt="image" src="https://github.com/user-attachments/assets/5715ecca-64a0-4579-9941-0261937a92f7" />
<img width="870" height="813" alt="image" src="https://github.com/user-attachments/assets/2bb37a52-03d8-4fce-ab05-14d9a9c8a268" />
<img width="1366" height="737" alt="image" src="https://github.com/user-attachments/assets/84a9656e-c60b-4809-9590-ed7a36832264" />
<img width="1898" height="906" alt="image" src="https://github.com/user-attachments/assets/03897bc7-9f37-4f57-b2ad-dd74ce3a679d" />





