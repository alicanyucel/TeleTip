# TeleTip

[![CI/CD](https://github.com/alicanyucel/TeleTip/actions/workflows/ci-cd.yml/badge.svg)](https://github.com/alicanyucel/TeleTip/actions/workflows/ci-cd.yml)
[![codecov](https://codecov.io/gh/alicanyucel/TeleTip/branch/master/graph/badge.svg)](https://codecov.io/gh/alicanyucel/TeleTip)

TeleTip, yapay zekâ destekli uzaktan sağlık hizmetleri için geliştirilen bir .NET Web API projesidir. Sistem; hasta ve doktor yönetimi, görüntülü görüşme, gerçek zamanlı chat, IoT sağlık verileri, DICOM görüntüleri, AI analiz modeli ve blockchain üzerinde sağlık kaydı doğrulama altyapısı içerir. Hastalar ayrıca yaklaşan görüşmeleri için kendi sorularını, belirtilerini ve hedeflerini gündem maddesi olarak hazırlayabilir; doktor görüşme sonrasında her maddeyi ele alındı veya takip gerekli olarak işaretleyebilir.

Projenin amacı; hastaların sağlık verilerini güvenli şekilde toplamak, doktorların bu verilere erişmesini kolaylaştırmak ve uzaktan sağlık hizmetlerini tek bir platformda sunmaktır. AI çıktıları ve ölçüm eğilimleri tanı veya doğrulanmış klinik risk skoru değildir; gerçek acil kararlar sağlık profesyonellerine aittir.

## İçindekiler

- [Teknolojiler](#teknolojiler)
- [Mimari](#mimari)
- [Gereksinimler](#gereksinimler)
- [Docker](#docker)
- [Linux ve Gömülü Linux Dağıtımı](#linux-ve-gömülü-linux-dağıtımı)
- [Kubernetes](#kubernetes)
- [Kurulum](#kurulum)
- [Veritabanı ve Code First](#veritabanı-ve-code-first)
- [Uygulamayı Çalıştırma](#uygulamayı-çalıştırma)
- [Swagger Kullanımı](#swagger-kullanımı)
- [API Kullanımı](#api-kullanımı)
- [Görüntülü Görüşme ve Chat](#görüntülü-görüşme-ve-chat)
- [Blockchain](#blockchain)
- [IoT ve AI](#iot-ve-ai)
- [DICOM Görüntü Yönetimi](#dicom-görüntü-yönetimi)
- [Samsung Galaxy Watch 8](#samsung-galaxy-watch-8)
- [Güvenlik](#güvenlik)
- [KVKK ve GDPR](#kvkk-ve-gdpr)
- [Proje Yapısı](#proje-yapısı)
- [Test ve Codecov Coverage](#test-ve-codecov-coverage)
- [Angular arayüzü](#angular-arayüzü)
- [Son eklenen özellikler](#son-eklenen-özellikler)
- [Kişilik eğilimleri öz değerlendirmesi](#kişilik-eğilimleri-öz-değerlendirmesi)
- [Mobil Proje](#mobil-proje)
- [Lisans](#lisans)

## Angular arayüzü

Angular uygulamasında giriş ve kayıt, genel bakış, profil, hasta ve doktor listeleri, görüşmeler ve bekleme listesi, bakım toplantıları, bakım planları ve takip görevleri, acil durum kayıtları, cihaz ve IoT yönetimi, sağlık kayıtları ve ölçüm analizi, DICOM, radyoloji, belirtiler, bildirimler, kişisel veriler, ürünler ve abonelik sayfaları bulunur. Görüşme ayrıntıları gündem ve mesajlaşmayı da içerir.

Sayfaların rotaları, erişim rolleri, çalışma adımları ve sınırlamaları için [Angular README](src/TeleTip.Angular/README.md) dosyasına bakın. Bazı backend iş akışlarının ekranları henüz yoktur. Görüşme ayrıntı sayfasında, görüşme devam ederken (durum "Devam ediyor") canlı görüntülü görüşme paneli bulunur. Acil durum ekranı **112'ye bağlı değildir** ve gerçek acil durumlarda 112 aranmalıdır.

## Son eklenen özellikler

- **Kişilik eğilimleri öz değerlendirmesi:** 250 soruluk forma genel bakıştan veya Canlı Yardım'dan ulaşılabilir. Sonuçlar kişisel hesapta saklanır.
- **Yapay zekâ destekli sesli ve yazılı Canlı Yardım:** Türkçe ve İngilizce konuşma metne dönüştürülür; kullanıcılar mesajlarını yazarak da gönderebilir. Genel sohbet soruları yerel Ollama'daki `qwen3:8b` modeline iletilir ve yanıtlar uygun yerel sesle okunabilir. Sayfa açma ve yönlendirme uygulamanın kendi eşleştirme kurallarıyla yapılır. Mikrofon izni, tarayıcı depolaması, yerel konuşma sesi ve çalışan Ollama gerekir. Docker kurulumu ve ayrıntılar [Angular rehberindedir](src/TeleTip.Angular/README.md#son-eklenen-özellikler).
- **Kamera/el hareketiyle oturum kapatma:** Demo dışındaki bir oturum açıkken kamera izni istenir ve el hareketleri cihazda tanınır. Kameraya **başparmak aşağı** işaretini en az 0,7 saniye tutmak veya eli belirgin biçimde aşağı indirmek oturumu kapatıp giriş sayfasına götürür. Kamera durumu ekranda belirtilir; kamera bu alandaki düğmeyle durdurulup yeniden başlatılabilir. Normal **Çıkış** düğmesi de kullanılabilir. Kamera görüntüsü cihazda işlenir; hareket tanıma modeli Google'dan indirilir. Kamera erişimi için HTTPS veya localhost gerekir.

## Kişilik eğilimleri öz değerlendirmesi

TeleTip, beş faktör yaklaşımından yararlanan, günlük yaşamda anlaşılması kolay ifadelerle hazırlanmış 250 soruluk özgün bir kişilik öz değerlendirmesi sunar. Bu çalışma, resmî NEO-PI-R envanteri veya doğrulanmış bir klinik tanı testi değildir.

- Hasta, doktor, yönetici ve operatörler oturum açarak genel bakıştaki **Kişilik eğilimleri testi** bağlantısını veya `/personality-assessment` adresini kullanabilir.
- Sorular 10'ar adetlik 25 sayfada sunulur; sayfa seçimi ve ilerleme göstergesi bulunur. Her soru 1–5 arasında yanıtlanır ve sonuç için bütün sorular tamamlanır.
- Sonuçlar yeniliğe açıklık, düzen ve sorumluluk, sosyal enerji, uyum ve anlayış ile duygusal hassasiyet başlıklarında kişisel özet olarak gösterilir.
- Gönderilen yanıtlar ve sonuçlar hesaba kaydedilir. Kullanıcı yalnızca kendi son sonucunu görüntüler ve testi yeniden çözebilir; bu özellik sonuçları doktorlarla paylaşmaz.

Kimlik doğrulaması gerektiren API uçları:

| Yöntem | Adres | İşlev |
| --- | --- | --- |
| GET | `/api/personality-assessment/questions` | Soruları ve yanıt seçeneklerini getirir. |
| POST | `/api/personality-assessment/me/results` | `answers` dizisinde 250 sorunun her biri için `questionId` ve 1–5 arası `value` alır; sonucu hesaplayıp kaydeder. |
| GET | `/api/personality-assessment/me/latest` | Oturum sahibinin en son sonucunu getirir; kayıt yoksa `null` döner. |

## Mobil Proje

Angular arayüzü Capacitor ile Android mobil projesine de paketlenmiştir. Mobil uygulama aynı ekranları, Angular API servislerini ve SignalR bağlantılarını kullanır; bunların çalışması için telefondan erişilebilen bir backend gerekir. Backend hazır olduğunda Angular klasöründeki `src/app/environments/environment.ts` dosyasında `apiUrl` değerini HTTPS backend adresine ayarlayın; telefonda `localhost` telefonun kendisini gösterir.

Debug APK üretmek için depo kökünden PowerShell'de:

```powershell
Set-Location TeleTip/src/TeleTip.Angular
npm ci --legacy-peer-deps
$env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
$env:ANDROID_SDK_ROOT = $env:ANDROID_HOME
npm run android:apk
```

APK `TeleTip/src/TeleTip.Angular/android/app/build/outputs/apk/debug/app-debug.apk` yolunda oluşturulur. Android proje ayrıntıları için [Angular README](src/TeleTip.Angular/README.md) dosyasına bakın.

## Teknolojiler

- .NET 10  (Backend)
- Angular 22 (Önyüz)
- Capacitor (Angular Android mobil uygulaması)
- ASP.NET Core Web API
- Entity Framework Core 10
- SQL Server
- MediatR ve CQRS
- SignalR
- WebRTC
- JWT Authentication ve Authorization
- Swagger / Swashbuckle
- Nethereum Web3
- Ethereum/EVM uyumlu blockchain
- Hardhat local blockchain
- Redis
- RabbitMQ ve MassTransit
- Serilog
- OpenTelemetry
- Health Checks
- Docker Compose
- MQTT / Mosquitto
- DICOM / fo-dicom
- Wear OS ve Kotlin
- Samsung Health entegrasyon sınırı

## Mimari

Çözüm aşağıdaki katmanlardan oluşur:

- **TeleTip.Domain**: Entity’ler, domain kuralları, result modeli ve repository abstraction’ları.
- **TeleTip.Application**: CQRS command/query’leri, handler’lar, DTO’lar ve uygulama abstraction’ları.
- **TeleTip.Infrastructure**: EF Core DbContext, repository’ler, SQL Server, Redis, RabbitMQ ve blockchain entegrasyonları.
- **TeleTip.WebAPI**: Controller’lar, SignalR hub’ı, Swagger, JWT ve WebRTC istemcisi.
- **TeleTip.Tests**: Test projesi.

## Gereksinimler

- Visual Studio 2026 veya .NET 10 SDK
- SQL Server Express veya SQL Server
- İsteğe bağlı: Docker Desktop
- Wear OS uygulaması için Android Studio, Android SDK ve JDK 17
- Blockchain için Node.js ve npm
- Kamera ve mikrofon erişimi için HTTPS veya localhost

## Docker

API ve servisler için Docker Compose dosyaları proje klasöründedir. Linux ve gömülü cihaz dağıtım adımları için [Linux ve Gömülü Linux Dağıtımı](#linux-ve-gömülü-linux-dağıtımı), Angular arayüzünün Docker ile çalıştırılması için [Angular README](src/TeleTip.Angular/README.md#docker) bölümüne bakın.

## Linux ve Gömülü Linux Dağıtımı

Web API, .NET 10 Linux container'ı olarak `linux/amd64` ve `linux/arm64` üzerinde çalışacak şekilde paketlenmiştir. ARM64, 64-bit Raspberry Pi OS ve benzeri gömülü Linux cihazları için uygundur. Cihazın Docker Engine ve Docker Compose eklentisini çalıştırabilmesi ve yeterli belleğe/depolama alanına sahip olması gerekir.

> SQL Server Linux container'ı ARM64 üzerinde desteklenmediğinden, gömülü cihaz dağıtımında SQL Server'ı x64 Linux sunucuda veya başka bir erişilebilir SQL Server ortamında çalıştırın. Linux masaüstü MAUI uygulama hedefi bu projede bulunmuyor; cihazlar MQTT üzerinden TeleTip API'ye veri gönderebilir.

Linux ARM64 cihazında `TeleTip` klasöründe örnek ortam dosyasını kopyalayın ve gerçek değerlerle güncelleyin:

```bash
cp .env.example .env
```

`.env` içindeki SQL Server bağlantısı uzak veritabanınıza erişmeli; RabbitMQ ve JWT secret değerlerini de değiştirin:

```dotenv
TELETIP_SQLSERVER_CONNECTION="Server=db.example.local;Database=TeleTip;User Id=teletip;Password=replace-with-a-secret;Encrypt=True;TrustServerCertificate=True"
RABBITMQ_DEFAULT_PASS="replace-with-a-secret"
TELETIP_JWT_SECRET="replace-with-at-least-64-random-characters"
```

Embedded compose dosyası API, Redis, RabbitMQ ve MQTT broker'ı cihazda başlatır; API'nin veritabanı bağlantısını `.env` dosyasından alır:

```bash
docker compose -f docker-compose.embedded.yml up --build -d
```

API `http://<cihaz-adresi>:5000` adresinde, MQTT broker `1883` portunda dinler. Mosquitto'nun örnek yapılandırması kimlik doğrulamasızdır; sağlık verileri içeren production dağıtımında broker erişimini TLS, kimlik doğrulama ve topic yetkilendirmesiyle koruyun.

Linux x64 veya ARM64 için çok mimarili imaj oluşturup registry'ye yayımlamak için Buildx kullanın:

```bash
docker buildx build --platform linux/amd64,linux/arm64 -t <registry>/teletip-api:latest --push .
```

## Kubernetes

[Kubernetes manifestleri](deploy/kubernetes/) Angular arayüzünü, API'yi ve DICOM dosyaları için kalıcı disk isteğini içerir. SQL Server, Redis, RabbitMQ, TLS kullanan MQTT ve TURN servisleri harici olarak sağlanmalıdır. API tek replica ile çalışır; veritabanı geçişleri uygulama açılırken uygulanır.

Arayüz imajını oluşturmadan önce `src/TeleTip.Angular/src/app/environments/environment.ts` içindeki `apiUrl` değerini `/api` yapın. Varsayılan `https://localhost:7139/api`, Kubernetes servis adresine yönelmez; `API_UPSTREAM` yalnızca Nginx yönlendirmesini ayarlar.

İmajlar, bağlantılar ve Kubernetes Secret'ları hazırlandıktan sonra `TeleTip` klasöründen:

```powershell
kubectl apply -f deploy\kubernetes\namespace.yaml
kubectl apply -f deploy\kubernetes\
kubectl get pods,services,pvc -n teletip
kubectl port-forward -n teletip service/teletip-web 8080:80
```

Port yönlendirmesiyle arayüz `http://localhost:8080` adresinden açılabilir. Dış erişim için ayrıca TLS'li Ingress veya yük dengeleyici gerekir. Secret anahtarları, kalıcı disk ve imaj oluşturma adımları için [Kubernetes kurulum rehberine](deploy/kubernetes/README.md) bakın. Dağıtım çalışan bir kümede henüz doğrulanmamıştır.

## Kurulum

Repository’yi klonlayın:

```powershell
git clone https://github.com/alicanyucel/TeleTip.git
cd TeleTip
```

NuGet paketlerini yükleyin ve solution’ı derleyin:

```powershell
dotnet restore
dotnet build
```

## Yapılandırma

SQL Server bağlantısı aşağıdaki dosyada bulunur:

```text
src/TeleTip.WebAPI/appsettings.json
```

Örnek:

```json
{
  "ConnectionStrings": {
	"SqlServer": "Data Source=DESKTOP-L6NJT48\\SQLEXPRESS;Initial Catalog=TeleTip;Integrated Security=True;Trust Server Certificate=True",
	"Redis": "localhost:6379",
	"RabbitMQ": "amqp://guest:guest@localhost:5672"
  }
}
```

Production ortamında connection string ve secret değerlerini `appsettings.json` yerine environment variable, User Secrets veya güvenli bir secret manager ile sağlayın.

## Veritabanı ve Code First

Proje EF Core Code First kullanır. Uygulama başlarken bekleyen migration’lar otomatik uygulanır.

Migration oluşturmak için:

```powershell
dotnet ef migrations add MigrationName `
  --project .\src\TeleTip.Infrastructure\TeleTip.Infrastructure.csproj `
  --startup-project .\src\TeleTip.WebAPI\TeleTip.WebAPI.csproj `
  --output-dir Persistence/Migrations
```

Migration’ı elle uygulamak için:

```powershell
dotnet ef database update `
  --project .\src\TeleTip.Infrastructure\TeleTip.Infrastructure.csproj `
  --startup-project .\src\TeleTip.WebAPI\TeleTip.WebAPI.csproj
```

Ana entity’ler:

- Patient
- Doctor
- TelemedicineConsultation
- IoTDevice
- HealthMeasurement
- Prescription
- MedicalReport
- AiAnalysis
- Notification
- ChatMessage

## Uygulamayı Çalıştırma

```powershell
dotnet run --project .\src\TeleTip.WebAPI\TeleTip.WebAPI.csproj
```

Adresler:

```text
HTTPS: https://localhost:7139
HTTP:  http://localhost:5270
Swagger: https://localhost:7139/swagger
```

Redis, RabbitMQ ve MQTT broker kullanılıyorsa Docker servislerini başlatabilirsiniz:

```powershell
docker compose up -d redis rabbitmq mosquitto
```

## Swagger Kullanımı

1. `https://localhost:7139/swagger` adresini açın.
2. Sağ üstteki **Authorize** butonuna tıklayın.
3. JWT token’ı girin.
4. **Authorize** butonuna basın.

Swagger Bearer header’ını otomatik oluşturur:

```http
Authorization: Bearer <JWT_TOKEN>
```

Token olmadan korumalı endpoint’ler `401 Unauthorized` döndürür.

### Kayıt ve giriş

- `POST /api/auth/register`: `Patient`, `Doctor` veya `Operator` hesabı oluşturur ve JWT döndürür. Hasta kaydında `dateOfBirth`; doktor kaydında `specialization` ve `licenseNumber` gerekir. Parola en az 12 karakter olmalıdır.
- `POST /api/auth/login`: E-posta/parolayı doğrular ve JWT döndürür.
- `Doctor` ve `Operator` kayıtları sırasıyla `Auth:DoctorRegistrationKey` ve `Auth:OperatorRegistrationKey` ile doğrulanır. Bu davet anahtarlarını yalnızca yetkili kişilere güvenli kanaldan verin; hasta rolü açık kayda uygundur.
- JWT’deki `sub`, oluşturulan kullanıcı ve hasta/doktor profilinin ortak GUID kimliğidir. Token ayrıca `role` ve tek `tenant_id` claim’i içerir.

Örnek hasta kaydı:

```json
{
  "firstName": "Ada",
  "lastName": "Yilmaz",
  "email": "ada@example.test",
  "password": "en-az-12-karakterli-parola",
  "role": "Patient",
  "dateOfBirth": "1990-01-15"
}
```

Örnek giriş:

```json
{
  "email": "ada@example.test",
  "password": "en-az-12-karakterli-parola"
}
```

### Postman koleksiyonu

`TeleTip.postman_collection.json` dosyasını Postman’a import edin. Önce Authentication klasöründen kayıt/giriş yapın; yanıttaki `accessToken` değerini `token` değişkenine kopyalayın. İsteklerdeki örnek GUID’leri, API’den aldığınız gerçek kayıt kimlikleriyle değiştirin. JWT, `sub`, `role` ve yetkili tenant’ı belirten tek bir `tenant_id` claim’i içerir. Hasta, doktor ve operatör işlemlerinde uygun rol token’ını kullanın.

Doctor/Patient yetkilendirmesinde JWT aşağıdaki claim’leri içermelidir:

```json
{
  "sub": "doktor-veya-hasta-entity-guid",
  "role": "Doctor"
}
```

`role` değeri `Doctor`, `Patient` veya acil sevk işlemleri için `Operator` olabilir; `sub` ilgili hesabın GUID kimliğiyle eşleşmelidir. Görüşme ve chat erişimi yalnızca `Doctor`/`Patient` rollerine açıktır ve kullanıcının ilgili danışmada katılımcı olmasını gerektirir; istemciden gönderilen rol bilgisi kullanılmaz.

| İşlem | Doktor | Hasta |
|---|---|---|
| Hasta listesini görüntüleme | Yalnızca atanmış hastalar | İzin verilmez |
| Hasta detayını görüntüleme | Atanmış hastalar | Yalnızca kendi kaydı |
| Görüşme ve chat geçmişi | Yalnızca katılımcısı olduğu görüşmeler | Yalnızca katılımcısı olduğu görüşmeler |
| Reçete/rapor oluşturma | Kendi kimliğiyle, atanmış hasta için | İzin verilmez |
| Cihaz ve ölçüm işlemleri | Atanmış hasta için | Yalnızca kendi kaydı için |

Diğer hasta sağlık verileri de kullanıcı kimliğine ve hasta-doktor atamasına göre filtrelenir. İzin verilmeyen veya kullanıcıya atanmamış görüşme/kayıtlar için ilgili endpoint kaydı döndürmez.

## API Kullanımı

Ana API adresi:

```text
/api/telecare
```

### Tüm API uçları

Aşağıdaki envanter, WebAPI controller’larında tanımlı HTTP uçlarının tamamını ve çalışma zamanı altyapı uçlarını listeler. `{id}` ve `{recordType}` yol parametrelerini gerçek değerlerle değiştirin. JWT ile korunan uçlarda Swagger’daki **Authorize** alanını kullanın; kaynak erişimi ayrıca kullanıcı rolü ve hasta/doktor/görüşme ilişkisine göre denetlenir. `Doctor` ve `DoctorOrPatient` ifadeleri ilgili JWT rol politikasını belirtir.

#### Çalışma zamanı ve gerçek zamanlı bağlantılar

| Method / transport | Path | Özet |
|---|---|---|
| GET | `/health` | Veritabanı ve kayıtlı servis sağlık kontrollerinin durumunu JSON olarak döndürür. |
| GET | `/metrics` | Prometheus tarafından kazınabilir uygulama metriklerini sunar; yalnızca güvenilir izleme ağına açılmalıdır. |
| WebSocket / SignalR | `/hubs/consultation` | Görüşme katılımcılarının gerçek zamanlı tele-tıp iletişimini sağlar. İstemci metotları: `JoinConsultation` (yetkili odaya katılma), `SendChatMessage` (sohbeti kaydetme/iletme), `SendOffer` ve `SendAnswer` (WebRTC sinyalleşmesi), `SendIceCandidate` (ICE aktarımı). Hub kimlik doğrulaması ve katılımcı kontrolü uygular. |
| WebSocket / SignalR | `/hubs/care-conference` | Bakım toplantısı görüntülü görüşmesinin WebRTC sinyalleşmesini yürütür (çoklu katılımcı, mesh). İstemci metotları: `JoinConference` (hasta, kurucu doktor ve izin açıkken daveti kabul eden doktorlar katılabilir; tamamlanmış/iptal toplantıya katılınamaz), `SendSignal` (teklif, yanıt ve ICE verisini aynı toplantıdaki hedef katılımcıya iletir). Katılımcı sayısı sınırlanmaz. |
| WebSocket / SignalR | `/hubs/emergency` | İstemci metotları: `JoinEmergency` (yetkili olay odasına katılma), `JoinOperatorQueue` (operatör kuyruğuna katılma), `JoinAssignedAmbulance` ve `JoinAmbulanceTracking` (yetkili takip gruplarına katılma), `UpdatePatientLocation` (hasta konumu), `UpdateAmbulanceLocation` (atanmış ambulans konumu). Her metot rol ve olay ilişkisini doğrular. |

#### IoT cihazları — `/api/iot/devices` (DoctorOrPatient)

Cihazı hasta JWT'siyle `/api/iot/devices` veya `/api/telecare/devices` üzerinden kaydedin. Yeni kayıt için hastanın kendi kaydı veya doktorun atanmış hastası olmalı; dönen `id` ölçümlerde kullanılacak cihaz kimliğidir. IoT uçları yetkili cihazları ve cihaz ölçümlerini yönetir; ölçümde hasta kimliği istek gövdesinden değil, kayıtlı cihazdan alınır.

| Method | Path | Özet |
|---|---|---|
| POST | `/api/iot/devices` | Erişimi doğrulanmış hasta için IoT cihazı kaydeder; `id` döndürür. |
| GET | `/api/iot/devices` | Kullanıcının erişebildiği IoT cihazlarını listeler. |
| GET | `/api/iot/devices/{id}` | Yetkili kullanıcının cihaz ayrıntılarını döndürür. |
| PUT | `/api/iot/devices/{id}` | Yetkili doktor/hasta cihaz adını, seri numarasını veya türünü günceller. |
| DELETE | `/api/iot/devices/{id}` | Cihazı devre dışı bırakır ve geri alınabilir biçimde siler. |
| GET | `/api/iot/devices/{deviceId}/measurements?page=1&pageSize=50` | Cihaza ait ölçümleri yeniden eskiye sayfalı listeler (`pageSize` en çok 100). |
| GET | `/api/iot/devices/{deviceId}/measurements/{measurementId}` | Cihazın tek ölçümünü döndürür. |
| POST | `/api/iot/devices/{deviceId}/measurements` | Aktif ve yetkili cihaza ait ölçümü kaydeder. |

Cihaz kayıt isteği örneği (`DeviceType`: `SmartWatch`, `BloodPressureMonitor` veya `Glucometer`):

```json
{
  "patientId": "00000000-0000-0000-0000-000000000001",
  "deviceId": "00000000-0000-0000-0000-000000000002",
  "name": "Galaxy Watch",
  "serialNumber": "WATCH-001",
  "type": "SmartWatch"
}
```

Saat ekranında gösterilen cihaz kayıt UUID'sini `deviceId` alanına gönderin; böylece veritabanındaki cihaz kimliği MQTT telemetrisindeki kimlikle eşleşir. Alan verilmezse sunucu yeni UUID üretir. Yanıt `201 Created` ile cihaz `id` değerini döndürür. API çağrısı için `Patient` JWT'si (yalnızca kendi hasta UUID'si) veya hastaya atanmış `Doctor` JWT'si gerekir. Kayıt, MQTT broker hesabı/parolasını otomatik olarak oluşturmaz.

Ölçüm isteği örneği:

```json
{
  "type": "HeartRate",
  "value": 72,
  "unit": "bpm",
  "measuredAt": "2026-12-05T10:25:00Z"
}
```

Geçerli ölçüm türleri: `HeartRate`, `BloodPressure`, `BloodGlucose`, `OxygenSaturation`, `BodyTemperature`, `Steps`.

#### Tele-tıp ve sağlık kayıtları — `/api/telecare`

| Method | Path | Özet / erişim |
|---|---|---|
| GET | `/api/telecare/patients` | Doktorun atanmış hastalarını listeler. (Doctor) |
| GET | `/api/telecare/patients/{id}` | Yetkili doktorun veya hastanın hasta profilini döndürür. (DoctorOrPatient) |
| POST | `/api/telecare/patients` | Yeni hasta profili oluşturur. (Doctor) |
| GET | `/api/telecare/doctors` | Doktor listesini döndürür. (DoctorOrPatient) |
| GET | `/api/telecare/doctors/{id}` | Belirtilen doktorun profilini döndürür. (DoctorOrPatient) |
| POST | `/api/telecare/doctors` | Yeni doktor profili oluşturur. (Doctor) |
| GET | `/api/telecare/consultations` | Kullanıcının katılımcısı olduğu görüşmeleri listeler. (DoctorOrPatient) |
| GET | `/api/telecare/consultations/{id}` | Görüşme katılımcısına görüşme ayrıntılarını döndürür. (DoctorOrPatient) |
| POST | `/api/telecare/consultations` | Yeni tele-tıp görüşmesi planlar. (DoctorOrPatient) |
| GET | `/api/telecare/consultations/{consultationId}/patient-agenda` | Görüşme katılımcılarına hastanın sorularını, belirti başlıklarını ve hedeflerini öncelik sırasıyla gösterir. (DoctorOrPatient) |
| POST | `/api/telecare/consultations/{consultationId}/patient-agenda` | Hastanın planlı veya devam eden görüşmeye gündem maddesi eklemesini sağlar; `text`, `category` (`Question`, `Symptom`, `Goal`) ve `priority` (`Standard`, `Important`) alır. (Patient) |
| PUT | `/api/telecare/consultations/{consultationId}/patient-agenda/{itemId}` | Hastanın henüz ele alınmamış kendi gündem maddesini düzenlemesini sağlar. (Patient) |
| DELETE | `/api/telecare/consultations/{consultationId}/patient-agenda/{itemId}` | Hastanın henüz ele alınmamış kendi gündem maddesini geri alınabilir biçimde kaldırır. (Patient) |
| POST | `/api/telecare/consultations/{consultationId}/patient-agenda/{itemId}/review` | Atanmış doktor gündem maddesini `Discussed` veya `FollowUpNeeded` olarak işaretleyip not ekler. (Doctor) |
| GET | `/api/telecare/devices` | Erişilebilir hastalara bağlı sağlık cihazlarını listeler. (DoctorOrPatient) |
| GET | `/api/telecare/devices/{id}` | Sağlık cihazı ayrıntılarını döndürür. (DoctorOrPatient) |
| POST | `/api/telecare/devices` | Hasta için sağlık cihazı kaydeder. (DoctorOrPatient) |
| GET | `/api/telecare/measurements` | Erişilebilir hastaların ölçümlerini listeler. (DoctorOrPatient) |
| GET | `/api/telecare/measurements/{id}` | Sağlık ölçümü ayrıntılarını döndürür. (DoctorOrPatient) |
| POST | `/api/telecare/measurements` | Hasta için sağlık ölçümü kaydeder. (DoctorOrPatient) |
| GET | `/api/telecare/patients/{patientId}/personal-baseline?windowDays=30` | Ölçümleri aynı hastanın geçmişiyle karşılaştıran, klinik eşik ve tanı kullanmayan istatistiksel eğilim özeti verir. (DoctorOrPatient; 7–90 gün) |
| GET | `/api/telecare/patients/{patientId}/measurement-continuity?windowDays=30` | Ölçüm serilerinin günlük dağılımını ve kişisel ölçüm sıklığına göre olası veri boşluklarını raporlar. (DoctorOrPatient; 7–90 gün) |
| GET | `/api/telecare/patients/{patientId}/device-measurement-agreement?windowDays=30&matchWindowMinutes=10` | Yakın zamanlarda farklı cihazlardan gelen aynı tür ve birimdeki ölçümlerin farklarını karşılaştırır; cihaz doğruluğu veya kalibrasyonu hakkında hüküm vermez. (DoctorOrPatient; 1–90 gün, 1–60 dakika) |
| GET | `/api/telecare/patients/{patientId}/health-timeline?fromUtc=...&toUtc=...&page=1&pageSize=100` | Ölçüm, reçete, rapor, görüşme, analiz ve acil durum kayıtlarını kaynak kimlikleriyle tek, sayfalı zaman çizelgesinde birleştirir. (DoctorOrPatient; en fazla 90 gün) |
| GET | `/api/telecare/patients/{patientId}/measurement-integrity?fromUtc=...&toUtc=...` | Ölçümlerde olası birebir mükerrer kayıtları, eksik/etkin olmayan cihaz kaynaklarını ve zaman damgası tutarsızlıklarını denetler; veriyi değiştirmez. (DoctorOrPatient; en fazla 90 gün) |
| GET | `/api/telecare/patients/{patientId}/symptoms?fromUtc=...&toUtc=...&page=1&pageSize=50` | Hastanın beyan ettiği belirti günlüğünü listeler; erişim hastanın kendisi veya atanmış doktorla sınırlıdır. |
| POST | `/api/telecare/patients/{patientId}/symptoms` | Hastanın kendi belirti kaydını oluşturur; şiddet 1–10, notlar en fazla 2.000 karakterdir. |
| GET | `/api/telecare/patients/{patientId}/symptoms/summary?fromUtc=...&toUtc=...` | Belirti sayısı, ortalama şiddet ve en sık kaydedilen belirtileri tanı iddiası olmadan özetler. (DoctorOrPatient; en fazla 90 gün) |
| GET | `/api/telecare/patients/{patientId}/symptoms/trends?fromUtc=...&toUtc=...` | Günlük belirti sayısı ve bildirilen şiddet eğilimini döndürür; klinik risk değerlendirmesi değildir. (DoctorOrPatient; en fazla 90 gün) |
| GET | `/api/telecare/patients/{patientId}/symptoms/{entryId}/episode-profile` | Belirti başlangıcı, süresi, bölgesi ve hastanın bildirdiği bağlamsal ayrıntıları döndürür. (DoctorOrPatient) |
| PUT | `/api/telecare/patients/{patientId}/symptoms/{entryId}/episode-profile` | Hastanın belirti epizodu profilini oluşturur veya günceller; tek belirti kaydı başına bir profil saklanır. (Patient) |
| GET | `/api/telecare/patients/{patientId}/symptoms/consultation-brief?fromUtc=...&toUtc=...&windowHours=6&measurementWindowMinutes=60&page=1&pageSize=50` | Belirti başına en yakın önceki doz kaydını ve ± ölçüm penceresindeki her türden en yakın sağlık ölçümünü kaynak kimlikleriyle sunar; tanı/tedavi kararı üretmez. (DoctorOrPatient; en fazla 90 gün) |
| GET | `/api/telecare/patients/{patientId}/symptoms/{entryId}` | Belirti günlüğü kaydını döndürür. (DoctorOrPatient) |
| PUT | `/api/telecare/patients/{patientId}/symptoms/{entryId}` | Hastanın kendi belirti kaydını günceller. (Patient) |
| DELETE | `/api/telecare/patients/{patientId}/symptoms/{entryId}` | Hastanın kendi belirti kaydını geri alınabilir biçimde siler. (Patient) |
| GET | `/api/telecare/patients/{patientId}/fhir-r4-bundle?fromUtc=...&toUtc=...` | Erişilebilir hastanın profili, ölçümleri, görüşmeleri, reçeteleri ve raporlarını FHIR R4 Bundle olarak dışa aktarır. (DoctorOrPatient; en fazla 90 gün) |
| GET | `/api/telecare/prescriptions` | Kullanıcının erişebildiği reçeteleri listeler. (DoctorOrPatient) |
| GET | `/api/telecare/prescriptions/{id}` | Reçete ayrıntılarını döndürür. (DoctorOrPatient) |
| POST | `/api/telecare/prescriptions` | Yetkili hasta için reçete oluşturur. (Doctor) |
| POST | `/api/telecare/prescriptions/{id}/sign` | Reçeteyi atanmış doktorun sunucu bütünlük imzasıyla imzalamasını sağlar. (Doctor) |
| GET | `/api/telecare/prescriptions/{id}/signature` | Reçetenin imzasını ve kayıt içeriğine göre bütünlük durumunu doğrular. (DoctorOrPatient) |
| GET | `/api/telecare/reports` | Erişilebilir tıbbi raporları listeler. (DoctorOrPatient) |
| GET | `/api/telecare/reports/{id}` | Tıbbi rapor içeriğini döndürür. (DoctorOrPatient) |
| POST | `/api/telecare/reports/{id}/plain-language-explanation` | Raporu yazan doktor için AI destekli sade Türkçe açıklama taslağı üretir; hasta göremez. (Doctor) |
| POST | `/api/telecare/reports/{id}/plain-language-explanation/approve` | Kaynak rapor değişmediyse doktorun taslağı onaylayıp hastaya açmasını sağlar. (Doctor) |
| GET | `/api/telecare/reports/{id}/plain-language-explanation` | Hasta veya raporu yazan doktor için güncel, onaylı sade açıklamayı döndürür; taslak hastaya gösterilmez. (DoctorOrPatient) |
| POST | `/api/telecare/reports` | Yetkili hasta için tıbbi rapor oluşturur. (Doctor) |
| POST | `/api/telecare/reports/{id}/sign` | Tıbbi raporu atanmış doktorun sunucu bütünlük imzasıyla imzalamasını sağlar. (Doctor) |
| GET | `/api/telecare/reports/{id}/signature` | Raporun imzasını ve kayıt içeriğine göre bütünlük durumunu doğrular. (DoctorOrPatient) |
| GET | `/api/telecare/analyses` | Erişilebilir yapay zekâ analizlerini listeler. (DoctorOrPatient) |
| GET | `/api/telecare/analyses/{id}` | Yapay zekâ analiz sonucunu döndürür. (DoctorOrPatient) |
| POST | `/api/telecare/analyses` | Hasta için analiz kaydı oluşturur. (Doctor) |
| POST | `/api/telecare/analyses/early-warning` | Hastanın önceki ölçümlerine göre tanı koymayan dikkat analizi üretir. (DoctorOrPatient) |
| POST | `/api/telecare/analyses/clinical-handover` | Ölçüm ve izinli kayıtlardan klinik devir özeti oluşturur. (DoctorOrPatient) |
| POST | `/api/telecare/analyses/plain-language` | Ölçüm kayıtlarını sade dille açıklar. (DoctorOrPatient) |
| POST | `/api/telecare/analyses/symptom-timeline` | Kayıtlarda belirtilen semptomları zaman sırasıyla özetler. (DoctorOrPatient) |
| POST | `/api/telecare/analyses/visit-questions` | Sağlık profesyoneline sorulabilecek görüşme soruları hazırlar. (DoctorOrPatient) |
| POST | `/api/telecare/patients/{patientId}/routine-review` | Bildirilen öğün ve uyku düzenini 1–14 günlük veriyle özetler; tanı, risk puanı veya diyet/tedavi reçetesi üretmez. (DoctorOrPatient; en fazla 42 öğün kaydı) |
| POST | `/api/telecare/analyses/specialty-suggestions` | Hastanın açıkça belirttiği şikâyetlerden en fazla üç olası branş önerir; tanı/aciliyet belirlemez. (DoctorOrPatient; `Symptoms` en fazla 3000 karakter) |
| POST | `/api/telecare/analyses/cultural-symptom-interpretation` | Hastanın özgün ifadesini koruyup belirsiz olası anlamlar ve doktor için netleştirme soruları sunar. (DoctorOrPatient; `OriginalPhrase` en fazla 1000 karakter) |
| POST | `/api/telecare/analyses/pre-consultation-summary` | Yaklaşan görüşme ve hastanın kayıtlarından doktor incelemesine sunulan SOAP taslağı oluşturur. (Doctor; planlanmış görüşme gerekir) |
| GET | `/api/telecare/consultations/{consultationId}/readiness-checklist` | Atanmış doktorun görüşme hazırlık kontrol kayıtlarını listeler. (Doctor) |
| POST | `/api/telecare/consultations/{consultationId}/readiness-checklist` | Doktor kimlik, konum, mahremiyet, acil plan, kayıt ve bağlantı kontrollerini denetlenebilir kayıt olarak ekler. (Doctor) |
| POST | `/api/telecare/analyses/generate` | Seçilen türde yapay zekâ analizi üretip kaydeder. (Doctor) |
| GET | `/api/telecare/notifications` | Kullanıcının erişebildiği bildirimleri listeler. (DoctorOrPatient) |
| GET | `/api/telecare/notifications/{id}` | Bildirim ayrıntılarını döndürür. (DoctorOrPatient) |
| POST | `/api/telecare/notifications` | Yetkili hasta için bildirim oluşturur. (Doctor) |
| GET | `/api/telecare/chat-messages?consultationId={guid}` | Görüşmenin mesaj geçmişini filtre ve sayfalama ile listeler. (DoctorOrPatient; `senderRole`, `sentAfter`, `sentBefore`, `page`, `pageSize` filtreleri desteklenir.) |
| GET | `/api/telecare/chat-messages/{id}` | Görüşme katılımcısına tek mesajı döndürür. (DoctorOrPatient) |
| POST | `/api/telecare/chat-messages` | Görüşme katılımcısının adına sohbet mesajı gönderir. (DoctorOrPatient) |
| GET | `/api/telecare/waitlist` | Hastanın kendi bekleme listesi kayıtlarını veya doktorun kendisine ait kayıtları listeler. (DoctorOrPatient) |
| POST | `/api/telecare/waitlist` | Hastanın seçtiği doktor ve uygunluk aralığı için bekleme listesine katılır. (Patient) |
| POST | `/api/telecare/waitlist/{id}/offer` | Doktor uygun saat teklifini hastaya uygulama içi bildirimle iletir; randevu otomatik oluşturulmaz. (Doctor) |
| POST | `/api/telecare/waitlist/{id}/accept` | Hasta süresi geçmemiş teklifi kabul eder ve randevu oluşturur. (Patient) |
| DELETE | `/api/telecare/waitlist/{id}` | Hasta kendi bekleme listesi kaydını iptal eder. (Patient) |
| GET | `/api/telecare/ice-servers?consultationId={guid}` | Görüşme için STUN/TURN adresleri ve geçici TURN kimlik bilgileri döndürür. (DoctorOrPatient) |
| GET | `/api/endpoints/count` | Uygulamada çalışma anında eşlenen HTTP route uç noktalarının gerçek sayısını döndürür. |

#### Demo bakım iş akışları

Controller'larda toplam **306 açık HTTP action route'u** bulunur; çalışma anındaki kesin sayı için `GET /api/endpoints/count` kullanılır. Bu sayı kalite veya klinik kapsam ölçüsü değildir; aşağıdaki aileler gerçek kayıt, yetki ve durum geçişleri sağlar.

**Özellik sınırları:** Pre-consultation SOAP taslağı, kayıtlara dayalı AI dikkat analizi, Health Connect veri aktarımı, reçeteye bağlı hasta doz günlüğü ve blockchain hash doğrulaması mevcuttur. Saatte Health Services ile canlı nabız/adım takibi yapılır; SpO₂ ve uyku kayıtları sağlayıcı Health Connect'e eşitledikten sonra okunabilir, bunlar saatten sürekli canlı akış değildir. AI skoru doğrulanmış kalp krizi/hipertansiyon tahmini değildir. İlaç günlük kaydı tek başına otomatik doz planı/hatırlatıcısı oluşturmaz. Sensör değerlerinden otomatik acil çağrı veya yakına bildirim tetiklenmez; klinik olarak doğrulanmış ölçüm eşikleri, cihaz doğrulaması ve kurum protokolü olmadan böyle bir alarm güvenli değildir. Üretim bulutuna gerçek deployment ayrıca bulut hesabı, secret'lar, veritabanı ve operasyonel doğrulama gerektirir; Compose dosyaları deployment altyapı şablonudur.

| Route family | Kapsam |
|---|---|
| `/api/telecare/patients/{patientId}/care-plans/**` | Doktor bakım planı, ölçülebilir hedefler, ilerleme ve inceleme kaydı oluşturur; hasta kendi hedef ilerlemesini günceller. |
| `/api/telecare/patients/{patientId}/medication-adherence/**` | Hasta reçetesine bağlı alınan/geciken/atlanan doz olayını kaydeder; tarihe göre günlüğü ve kayıt dağılımını görür. Yokluğu atlanan doz sayılmaz. |
| `/api/telecare/patients/{patientId}/measurement-insights/**` | Ölçümlerin zaman aralığı, eğilim, kaynak cihaz ve betimleyici dağılım görünümlerini sağlar; tanı üretmez. |
| `/api/telecare/agenda/**` ve `/api/telecare/consultations/{id}/...` | Katılımcı ajandası, onay, görüşme başlatma/tamamlama/iptal ve süre bilgilerini yönetir. |
| `/api/telecare/consultations/{id}/patient-agenda/**` | Hastanın görüşme öncesi kendi soru, belirti ve hedeflerini hazırlamasını; doktorun görüşme sonrası ele alınanları ve takip gerekenleri not etmesini sağlar. |
| `/api/telecare/notifications/inbox/**` | Bildirim kutusunu okundu durumu ve türe göre filtreler; tekil ve toplu okundu işlemleri sunar. |
| `/api/care-action-items/**` | Bakım konferansından çıkan doktor takip görevlerini atar, son tarih ve durumlarını izler. |
| `/api/telecare/patients/{patientId}/symptoms/**` | Belirti günlüğü için takvim, sıklık, dağılım ve CSV dışa aktarım görünümleri sunar; yüksek şiddet filtresi triyaj değildir. |

#### Tele-tıp güncelleme ve silme işlemleri — `/api/telecare`

Silme işlemleri kaydı geri alınabilir biçimde pasife alır. Her uç yalnızca kullanıcının yetkili olduğu kendi kaydına/hastasına uygulanır.

| Method | Path | Özet / erişim |
|---|---|---|
| PUT / DELETE | `/api/telecare/patients/{id}` | Hasta kendi profil bilgilerini günceller veya profilini pasife alır. (DoctorOrPatient; kendi kaydı) |
| PUT / DELETE | `/api/telecare/doctors/{id}` | Doktor kendi profilini günceller veya hesabını pasife alır. (Doctor) |
| PUT / DELETE | `/api/telecare/consultations/{id}` | Doktor görüşmeyi yeniden planlar veya iptal eder. (Doctor) |
| PUT / DELETE | `/api/telecare/devices/{id}` | Yetkili kullanıcı cihaz bilgilerini günceller veya cihazı pasife alır. (DoctorOrPatient) |
| PUT / DELETE | `/api/telecare/measurements/{id}` | Doktor ölçümü düzeltir veya pasife alır. (Doctor) |
| PUT / DELETE | `/api/telecare/prescriptions/{id}` | Reçeteyi yazan doktor reçeteyi günceller veya pasife alır. (Doctor) |
| PUT / DELETE | `/api/telecare/reports/{id}` | Raporu oluşturan doktor raporu günceller veya pasife alır. (Doctor) |
| PUT / DELETE | `/api/telecare/analyses/{id}` | Doktor analiz kaydını günceller veya pasife alır. (Doctor) |
| PUT / DELETE | `/api/telecare/notifications/{id}` | Doktor bildirimi günceller; yetkili kullanıcı bildirimi pasife alabilir. (DoctorOrPatient; güncelleme Doctor) |
| PUT / DELETE | `/api/telecare/chat-messages/{id}` | Görüşme katılımcısı kendi mesajını düzenler veya pasife alır. (DoctorOrPatient) |

#### Acil durum — `/api/emergency`

| Method | Path | Özet / erişim |
|---|---|---|
| POST | `/api/emergency/incidents` | Hastanın acil çağrısını ve başlangıç konumunu kaydeder, operatör kuyruğuna bildirir. |
| GET | `/api/emergency/incidents/open` | Operatörlerin üstlenebileceği atanmamış çağrıları listeler. |
| GET | `/api/emergency/tracking/live` | Canlı harita için filo, açık çağrı ve operatör görev özetini döndürür. |
| GET | `/api/emergency/incidents/mine` | Giriş yapan operatörün tamamlanmamış çağrılarını listeler. |
| POST | `/api/emergency/incidents/{id}/claim` | Operatörün bekleyen çağrıyı üstlenmesini ve atamayı kaydeder. |
| POST | `/api/emergency/incidents/{id}/handoff-capsules` | Hasta açık onayla 1–10 dakika geçerli tek kullanımlık paylaşım belirteci üretir. (Patient) |
| POST | `/api/emergency/handoff-capsules/redeem` | Belirteci atomik olarak bir kez tüketip sınırlı acil durum özetini döndürür. (Belirteç sahibi; JWT gerekmez) |
| GET | `/api/emergency/offline-relay/public-key` | Bluetooth paketini RSA-OAEP ile şifrelemek için public key döndürür. (Anonim) |
| POST | `/api/emergency/offline-relay/redeem` | Encrypted relay gövdesini çözüp tek kullanımlık kapsülü atomik olarak tüketir. (Anonim) |
| POST | `/api/emergency/incidents/{id}/dispatch` | Çağrıya uygun en yakın müsait ambulansı atar. |
| GET | `/api/emergency/incidents/{id}` | Çağrı sahibine veya görevlendirilmiş operatöre çağrı ayrıntılarını döndürür. |
| PUT | `/api/emergency/incidents/{id}/patient-location` | Hastanın aktif çağrı konumunu günceller ve takip ekranına iletir. |
| PUT | `/api/emergency/incidents/{id}/status` | Yetkili hasta veya operatör çağrı durumunu değiştirir. |
| GET | `/api/emergency/incidents/{id}/locations` | Çağrının hasta ve ambulans konum geçmişini döndürür. |
| GET | `/api/emergency/incidents/{id}/events` | Çağrının zaman damgalı işlem günlüğünü döndürür. |
| GET | `/api/emergency/ambulances` | Operatöre ambulansları, yeteneklerini ve GPS güncelliğini listeler. |
| POST | `/api/emergency/ambulances` | Operatör yetkisiyle ambulans kaydı oluşturur. |
| POST | `/api/emergency/ambulances/{id}/device-token` | Ambulans cihazı için tek kullanımlık GPS erişim anahtarı üretir. |
| PUT | `/api/emergency/ambulances/{id}/device-location` | Cihaz anahtarıyla ambulans GPS konumunu kaydeder ve canlı yayınlar. |
| PUT | `/api/emergency/ambulances/{id}/location` | Operatör ambulans konumunu elle günceller. |
| PUT | `/api/emergency/ambulances/{id}/status` | Ambulansın müsait veya çevrimdışı durumunu değiştirir. |
| PUT | `/api/emergency/ambulances/{id}/availability` | Ambulans müsaitliğini ve oksijen/AED yeteneklerini günceller. |
| GET | `/api/emergency/incidents/{id}/response-recommendation` | Yol ağı mesafe/süresine, konum güncelliğine, müsaitliğe ve ekipmana göre ambulans önerileri sunar. |
| GET | `/api/emergency/incidents/{id}/route?ambulanceId={guid}` | Operatöre ambulans-olay arası km, tahmini süre ve haritada çizilebilir GeoJSON LineString rota döndürür. Yalnızca olayın atanmış doktoru çağırabilir. |
| GET | `/api/emergency/incidents/{id}/route-alternatives?ambulanceId={guid}` | Aynı yol için en fazla üç alternatif güzergâhı km, ETA ve GeoJSON çizgi geometrisiyle verir; yalnızca olayın atanmış doktoru çağırabilir. |
| GET | `/api/emergency/incidents/{id}/route-guidance?ambulanceId={guid}&language=tr` | Türkçe (`tr`) veya İngilizce (`en`) dönüş/yol talimatlarını, manevra konumlarını, km ve ETA'yı döndürür; yalnızca olayın atanmış doktoru çağırabilir. Varsayılan dil `Accept-Language` tercihidir; desteklenmeyen tercihte Türkçe kullanılır. |
| POST | `/api/emergency/incidents/{id}/acknowledgements` | Operatör veya atanmış ambulans için görevi kabul kaydı oluşturur. |
| PUT | `/api/emergency/patient-profile` | Hastanın acil durumda paylaşılacak kritik sağlık bilgilerini kaydeder. |
| GET | `/api/emergency/incidents/{id}/patient-emergency-profile` | Yetkili operatöre hastanın paylaşım izni verdiği kritik bilgileri gösterir ve erişimi kaydeder. |
| POST | `/api/emergency/incidents/{id}/escalations` | Açık çağrı için gerekçeli eskalasyon oluşturur ve operatör kuyruğuna bildirir. |
| GET | `/api/emergency/incidents/{id}/handoff-report` | Hastane devri için çağrı, ambulans, konum ve işlem zaman çizelgesini hazırlar. |
| POST | `/api/emergency/incidents/{id}/share-handoff` | Atanmış operatörün açık onayıyla acil profil paylaşım izni etkin hastanın sınırlı özetini olayın kimliği doğrulanmış uygulama içi katılımcılarına SignalR ile iletir; dış 112/acil servis entegrasyonu değildir. |
| GET | `/api/emergency/operations/metrics` | Son 1–90 günün çağrı, eskalasyon ve yanıt/sevk/varış sürelerini raporlar. |
| POST | `/api/emergency/ambulances/{id}/heartbeat` | Ambulans cihaz anahtarıyla çevrimiçi sinyalini doğrular ve zamanını günceller. |

Acil durum uçlarının çoğu JWT ve kaynak bazlı yetkilendirme uygular; hasta ve operatör uçlarının rol kısıtları işleme göre değişir. `PUT /api/emergency/ambulances/{id}/device-location` anonim erişime açıktır ancak `X-Ambulance-Token` gerektirir. Ambulans cihaz anahtarı üreten, konum/heartbeat gönderen veya görev onayı veren uçlarda ilgili cihaz anahtarını kullanın. Rota hesabı OSRM uyumlu yönlendirme servisini kullanır; varsayılan `http://localhost:5000/` adresinde OSRM uyumlu sunucunuzu çalıştırın veya `MapRouting:BaseUrl` ayarıyla kendi sunucunuzu belirtin. Hasta/ambulans konumları hassas veri olduğundan varsayılan yapılandırma bunları üçüncü taraf servise göndermez; harici servis kullanmadan önce veri işleme ve gizlilik gereksinimlerinizi doğrulayın. Rota yanıtındaki GeoJSON `geometry.coordinates` değerleri `[longitude, latitude]` sırasındadır ve Leaflet/MapLibre gibi harita istemcilerinde çizilebilir. Tahmin canlı trafiği/acil araç önceliğini kapsamayabilir; gerçek sevk ve navigasyon kararını operatör doğrulamalıdır.

### Controller uçlarının tam listesi

Aşağıdaki kaynak envanteri 38 controller’daki **314 HTTP method/route kaydını** listeler. `{...}` biçimindeki yol parametrelerini gerçek değerlerle değiştirin; `:guid` ve `:int` gibi kısıtlar route eşleşmesinin parçasıdır. Erişim controller/action yetkilendirme politikaları ve kaynak bazlı kontrollerle ayrıca sınırlandırılır. Üstteki konu bazlı tablolar açıklama ve kullanım örnekleri içindir; bu liste tam referanstır.

#### `AuthController`

- `POST /api/auth/register`
- `POST /api/auth/login`

#### `BlockchainController`

- `POST /api/blockchain/health-records/{recordType}/{id:guid}/notarize`
- `POST /api/blockchain/health-records/{recordType}/{id:guid}`
- `PUT /api/blockchain/health-records/{recordType}/{id:guid}`
- `GET /api/blockchain/health-records/{recordType}/{id:guid}`
- `DELETE /api/blockchain/health-records/{recordType}/{id:guid}`

#### `CareActionItemsController`

- `GET /api/care-action-items`
- `GET /api/care-action-items/mine`
- `GET /api/care-action-items/overdue`
- `GET /api/care-action-items/due-soon`
- `GET /api/care-action-items/due-today`
- `GET /api/care-action-items/summary`
- `GET /api/care-action-items/patients/{patientId:guid}`
- `GET /api/care-action-items/conferences/{conferenceId:guid}`
- `GET /api/care-action-items/{id:guid}`
- `PUT /api/care-action-items/{id:guid}`
- `PUT /api/care-action-items/{id:guid}/assignee`
- `POST /api/care-action-items/{id:guid}/start`
- `POST /api/care-action-items/{id:guid}/complete`
- `POST /api/care-action-items/{id:guid}/cancel`

#### `CareConferencesController`

- `GET /api/care-conferences`
- `POST /api/care-conferences`
- `GET /api/care-conferences/{id:guid}`
- `PUT /api/care-conferences/{id:guid}/sharing-consent`
- `POST /api/care-conferences/{id:guid}/participants`
- `POST /api/care-conferences/{id:guid}/participants/accept`
- `PUT /api/care-conferences/{id:guid}/status`
- `POST /api/care-conferences/{id:guid}/notes`
- `POST /api/care-conferences/{id:guid}/decisions`
- `POST /api/care-conferences/{id:guid}/action-items`
- `PUT /api/care-conferences/action-items/{id:guid}/status`
- `POST /api/care-conferences/{id:guid}/ai-summary`

#### `ConsultationReadinessController`

- `GET /api/telecare/consultations/{consultationId:guid}/readiness-checklist`
- `POST /api/telecare/consultations/{consultationId:guid}/readiness-checklist`

#### `ConsultationWaitlistController`

- `GET /api/telecare/waitlist`
- `POST /api/telecare/waitlist`
- `POST /api/telecare/waitlist/{id:guid}/offer`
- `POST /api/telecare/waitlist/{id:guid}/accept`
- `DELETE /api/telecare/waitlist/{id:guid}`

#### `ConsultationWorkflowController`

- `GET /api/telecare/agenda/upcoming`
- `GET /api/telecare/agenda/today`
- `GET /api/telecare/agenda/history`
- `GET /api/telecare/agenda/calendar`
- `GET /api/telecare/agenda/summary`
- `GET /api/telecare/agenda/unconfirmed`
- `GET /api/telecare/agenda/status/{status}`
- `GET /api/telecare/agenda/date/{date}`
- `GET /api/telecare/agenda/next`
- `GET /api/telecare/consultations/{consultationId:guid}/status`
- `GET /api/telecare/consultations/{consultationId:guid}/participants`
- `GET /api/telecare/consultations/{consultationId:guid}/duration`
- `GET /api/telecare/consultations/{consultationId:guid}/readiness`
- `GET /api/telecare/consultations/{consultationId:guid}/notes`
- `POST /api/telecare/consultations/{consultationId:guid}/patient-confirmation`
- `POST /api/telecare/consultations/{consultationId:guid}/doctor-confirmation`
- `POST /api/telecare/consultations/{consultationId:guid}/start`
- `POST /api/telecare/consultations/{consultationId:guid}/complete`
- `POST /api/telecare/consultations/{consultationId:guid}/cancel`

#### `DashboardController`

- `GET /api/dashboard/summary`

#### `DeviceMeasurementAgreementController`

- `GET /api/telecare/patients/{patientId:guid}/device-measurement-agreement`

#### `DicomController`

- `POST /api/dicom/upload`
- `GET /api/dicom`
- `GET /api/dicom/{id:guid}`
- `PUT /api/dicom/{id:guid}`
- `DELETE /api/dicom/{id:guid}`
- `GET /api/dicom/{id:guid}/download`
- `POST /api/dicom/{id:guid}/analyze`

#### `EmergencyController`

- `POST /api/emergency/incidents`
- `GET /api/emergency/incidents/open`
- `GET /api/emergency/tracking/live`
- `GET /api/emergency/incidents/mine`
- `POST /api/emergency/incidents/{id:guid}/claim`
- `POST /api/emergency/incidents/{id:guid}/dispatch`
- `GET /api/emergency/incidents/{id:guid}`
- `PUT /api/emergency/incidents/{id:guid}/patient-location`
- `PUT /api/emergency/incidents/{id:guid}/status`
- `GET /api/emergency/incidents/{id:guid}/locations`
- `GET /api/emergency/incidents/{id:guid}/events`
- `GET /api/emergency/ambulances`
- `POST /api/emergency/ambulances`
- `POST /api/emergency/ambulances/{id:guid}/device-token`
- `PUT /api/emergency/ambulances/{id:guid}/device-location`
- `PUT /api/emergency/ambulances/{id:guid}/location`
- `PUT /api/emergency/ambulances/{id:guid}/status`

#### `EmergencyHandoffCapsulesController`

- `GET /api/emergency/offline-relay/public-key`
- `POST /api/emergency/offline-relay/redeem`
- `POST /api/emergency/incidents/{id:guid}/handoff-capsules`
- `POST /api/emergency/handoff-capsules/redeem`

#### `EmergencyOperationsController`

- `PUT /api/emergency/ambulances/{id:guid}/availability`
- `GET /api/emergency/incidents/{id:guid}/response-recommendation`
- `GET /api/emergency/incidents/{id:guid}/route`
- `GET /api/emergency/incidents/{id:guid}/route-alternatives`
- `GET /api/emergency/incidents/{id:guid}/route-guidance`
- `POST /api/emergency/incidents/{id:guid}/acknowledgements`
- `PUT /api/emergency/patient-profile`
- `GET /api/emergency/incidents/{id:guid}/patient-emergency-profile`
- `POST /api/emergency/incidents/{id:guid}/escalations`
- `GET /api/emergency/incidents/{id:guid}/handoff-report`
- `POST /api/emergency/incidents/{id:guid}/share-handoff`
- `GET /api/emergency/operations/metrics`
- `POST /api/emergency/ambulances/{id:guid}/heartbeat`

#### `EndpointCountController`

- `GET /api/endpoints/count`

#### `FhirExportController`

- `GET /api/telecare/patients/{patientId:guid}/fhir-r4-bundle`

#### `IceServersController`

- `GET /api/telecare/ice-servers`

#### `IoTDevicesController`

- `POST /api/iot/devices`
- `GET /api/iot/devices`
- `GET /api/iot/devices/{id:guid}`
- `PUT /api/iot/devices/{id:guid}`
- `DELETE /api/iot/devices/{id:guid}`
- `GET /api/iot/devices/{deviceId:guid}/measurements`
- `POST /api/iot/devices/{deviceId:guid}/measurements`
- `GET /api/iot/devices/{deviceId:guid}/measurements/{measurementId:guid}`

#### `MeasurementContinuityController`

- `GET /api/telecare/patients/{patientId:guid}/measurement-continuity`

#### `MeasurementIntegrityController`

- `GET /api/telecare/patients/{patientId:guid}/measurement-integrity`

#### `MedicationAdherenceController`

- `GET /api/telecare/patients/{patientId:guid}/medication-adherence`
- `POST /api/telecare/patients/{patientId:guid}/medication-adherence`
- `GET /api/telecare/patients/{patientId:guid}/medication-adherence/summary`
- `GET /api/telecare/patients/{patientId:guid}/medication-adherence/calendar`
- `GET /api/telecare/patients/{patientId:guid}/medication-adherence/trends`
- `GET /api/telecare/patients/{patientId:guid}/medication-adherence/medications`
- `GET /api/telecare/patients/{patientId:guid}/medication-adherence/prescriptions/{prescriptionId:guid}`
- `GET /api/telecare/patients/{patientId:guid}/medication-adherence/prescriptions/{prescriptionId:guid}/summary`
- `GET /api/telecare/patients/{patientId:guid}/medication-adherence/{entryId:guid}`
- `PUT /api/telecare/patients/{patientId:guid}/medication-adherence/{entryId:guid}`
- `DELETE /api/telecare/patients/{patientId:guid}/medication-adherence/{entryId:guid}`
- `POST /api/telecare/patients/{patientId:guid}/medication-adherence/{entryId:guid}/confirm`
- `POST /api/telecare/patients/{patientId:guid}/medication-adherence/{entryId:guid}/skip`
- `GET /api/telecare/patients/{patientId:guid}/medication-adherence/today`
- `GET /api/telecare/patients/{patientId:guid}/medication-adherence/skipped`
- `GET /api/telecare/patients/{patientId:guid}/medication-adherence/delayed`
- `GET /api/telecare/patients/{patientId:guid}/medication-adherence/reports/weekly`
- `GET /api/telecare/patients/{patientId:guid}/medication-adherence/reports/monthly`

#### `NotificationInboxController`

- `GET /api/telecare/notifications/inbox/unread`
- `GET /api/telecare/notifications/inbox/read`
- `GET /api/telecare/notifications/inbox/unread-count`
- `GET /api/telecare/notifications/inbox/summary`
- `GET /api/telecare/notifications/inbox/types`
- `GET /api/telecare/notifications/inbox/type/{type}`
- `GET /api/telecare/notifications/inbox/range`
- `GET /api/telecare/notifications/inbox/recent`
- `GET /api/telecare/notifications/inbox/consultations/{consultationId:guid}`
- `GET /api/telecare/notifications/inbox/daily-summary`
- `GET /api/telecare/notifications/inbox/preferences`
- `PUT /api/telecare/notifications/inbox/preferences`
- `POST /api/telecare/notifications/inbox/{notificationId:guid}/read`
- `POST /api/telecare/notifications/inbox/{notificationId:guid}/unread`
- `POST /api/telecare/notifications/inbox/read-all`
- `POST /api/telecare/notifications/inbox/type/{type}/read-all`
- `POST /api/telecare/notifications/inbox/consultations/{consultationId:guid}/read-all`
- `GET /api/telecare/notifications/inbox/{notificationId:guid}/status`

#### `PatientCarePlansController`

- `GET /api/telecare/patients/{patientId:guid}/care-plans`
- `GET /api/telecare/patients/{patientId:guid}/care-plans/active`
- `GET /api/telecare/patients/{patientId:guid}/care-plans/history`
- `GET /api/telecare/patients/{patientId:guid}/care-plans/overdue-goals`
- `POST /api/telecare/patients/{patientId:guid}/care-plans`
- `GET /api/telecare/patients/{patientId:guid}/care-plans/{planId:guid}`
- `PUT /api/telecare/patients/{patientId:guid}/care-plans/{planId:guid}`
- `DELETE /api/telecare/patients/{patientId:guid}/care-plans/{planId:guid}`
- `GET /api/telecare/patients/{patientId:guid}/care-plans/{planId:guid}/summary`
- `GET /api/telecare/patients/{patientId:guid}/care-plans/{planId:guid}/goals`
- `POST /api/telecare/patients/{patientId:guid}/care-plans/{planId:guid}/goals`
- `GET /api/telecare/patients/{patientId:guid}/care-plans/{planId:guid}/goals/{goalId:guid}`
- `PUT /api/telecare/patients/{patientId:guid}/care-plans/{planId:guid}/goals/{goalId:guid}`
- `DELETE /api/telecare/patients/{patientId:guid}/care-plans/{planId:guid}/goals/{goalId:guid}`
- `PUT /api/telecare/patients/{patientId:guid}/care-plans/{planId:guid}/goals/{goalId:guid}/progress`
- `POST /api/telecare/patients/{patientId:guid}/care-plans/{planId:guid}/activate`
- `POST /api/telecare/patients/{patientId:guid}/care-plans/{planId:guid}/pause`
- `POST /api/telecare/patients/{patientId:guid}/care-plans/{planId:guid}/complete`
- `GET /api/telecare/patients/{patientId:guid}/care-plans/{planId:guid}/reviews`
- `POST /api/telecare/patients/{patientId:guid}/care-plans/{planId:guid}/reviews`
- `GET /api/telecare/patients/{patientId:guid}/care-plans/{planId:guid}/reviews/{reviewId:guid}`

#### `PatientHealthTimelineController`

- `GET /api/telecare/patients/{patientId:guid}/health-timeline`

#### `PatientMeasurementInsightsController`

- `GET /api/telecare/patients/{patientId:guid}/measurement-insights/latest`
- `GET /api/telecare/patients/{patientId:guid}/measurement-insights/latest/{type}`
- `GET /api/telecare/patients/{patientId:guid}/measurement-insights/range`
- `GET /api/telecare/patients/{patientId:guid}/measurement-insights/summary`
- `GET /api/telecare/patients/{patientId:guid}/measurement-insights/trends/daily`
- `GET /api/telecare/patients/{patientId:guid}/measurement-insights/trends/weekly`
- `GET /api/telecare/patients/{patientId:guid}/measurement-insights/trends/monthly`
- `GET /api/telecare/patients/{patientId:guid}/measurement-insights/calendar`
- `GET /api/telecare/patients/{patientId:guid}/measurement-insights/coverage`
- `GET /api/telecare/patients/{patientId:guid}/measurement-insights/extrema/{type}`
- `GET /api/telecare/patients/{patientId:guid}/measurement-insights/variability/{type}`
- `GET /api/telecare/patients/{patientId:guid}/measurement-insights/compare`
- `GET /api/telecare/patients/{patientId:guid}/measurement-insights/devices`
- `GET /api/telecare/patients/{patientId:guid}/measurement-insights/devices/{deviceId:guid}`
- `GET /api/telecare/patients/{patientId:guid}/measurement-insights/types`
- `GET /api/telecare/patients/{patientId:guid}/measurement-insights/units/{type}`
- `GET /api/telecare/patients/{patientId:guid}/measurement-insights/today`
- `GET /api/telecare/patients/{patientId:guid}/measurement-insights/recent`

#### `PatientReportExplanationsController`

- `POST /api/telecare/reports/{reportId:guid}/plain-language-explanation`
- `POST /api/telecare/reports/{reportId:guid}/plain-language-explanation/approve`
- `GET /api/telecare/reports/{reportId:guid}/plain-language-explanation`

#### `PatientRoutineReviewController`

- `POST /api/telecare/patients/{patientId:guid}/routine-review`

#### `PatientSymptomEpisodeProfilesController`

- `GET /api/telecare/patients/{patientId:guid}/symptoms/{entryId:guid}/episode-profile`
- `PUT /api/telecare/patients/{patientId:guid}/symptoms/{entryId:guid}/episode-profile`

#### `PatientSymptomClinicalContextController`

- `GET /api/telecare/patients/{patientId:guid}/symptoms/consultation-brief`

#### `PatientSymptomReportingController`

- `GET /api/telecare/patients/{patientId:guid}/symptoms/latest`
- `GET /api/telecare/patients/{patientId:guid}/symptoms/by-name/{symptom}`
- `GET /api/telecare/patients/{patientId:guid}/symptoms/severity/{severity:int}`
- `GET /api/telecare/patients/{patientId:guid}/symptoms/calendar`
- `GET /api/telecare/patients/{patientId:guid}/symptoms/monthly-trends`
- `GET /api/telecare/patients/{patientId:guid}/symptoms/top-symptoms`
- `GET /api/telecare/patients/{patientId:guid}/symptoms/high-severity`
- `GET /api/telecare/patients/{patientId:guid}/symptoms/counts`
- `GET /api/telecare/patients/{patientId:guid}/symptoms/frequency/{symptom}`
- `GET /api/telecare/patients/{patientId:guid}/symptoms/oldest`
- `GET /api/telecare/patients/{patientId:guid}/symptoms/severity-distribution`
- `GET /api/telecare/patients/{patientId:guid}/symptoms/export`

#### `PatientSymptomsController`

- `GET /api/telecare/patients/{patientId:guid}/symptoms`
- `POST /api/telecare/patients/{patientId:guid}/symptoms`
- `GET /api/telecare/patients/{patientId:guid}/symptoms/summary`
- `GET /api/telecare/patients/{patientId:guid}/symptoms/trends`
- `GET /api/telecare/patients/{patientId:guid}/symptoms/{entryId:guid}`
- `PUT /api/telecare/patients/{patientId:guid}/symptoms/{entryId:guid}`
- `DELETE /api/telecare/patients/{patientId:guid}/symptoms/{entryId:guid}`

#### `PersonalHealthBaselineController`

- `GET /api/telecare/patients/{patientId:guid}/personal-baseline`

#### `PrivacyController`

- `GET /api/privacy/export`
- `POST /api/privacy/requests`
- `POST /api/privacy/deletion-requests`
- `GET /api/privacy/requests`

#### `ProductMutationsController`

- `PUT /api/products/{id:guid}`
- `DELETE /api/products/{id:guid}`

#### `ProductsController`

- `GET /api/products`
- `GET /api/products/{id:guid}`
- `POST /api/products`

#### `RadiologyController`

- `GET /api/radiology/orders`
- `GET /api/radiology/worklist`
- `POST /api/radiology/orders`
- `PUT /api/radiology/orders/{id:guid}`
- `DELETE /api/radiology/orders/{id:guid}`
- `GET /api/radiology/orders/{id:guid}`
- `POST /api/radiology/orders/{id:guid}/assign`
- `POST /api/radiology/orders/{id:guid}/start`
- `POST /api/radiology/orders/{id:guid}/complete`
- `GET /api/radiology/reports`
- `POST /api/radiology/reports`
- `PUT /api/radiology/reports/{id:guid}`
- `DELETE /api/radiology/reports/{id:guid}`
- `GET /api/radiology/reports/{id:guid}`
- `POST /api/radiology/reports/{id:guid}/preliminary`
- `POST /api/radiology/reports/{id:guid}/sign`
- `GET /api/radiology/reports/{id:guid}/verify`
- `POST /api/radiology/reports/{id:guid}/amend`
- `POST /api/radiology/critical-results/{reportId:guid}/acknowledge`

#### `SubscriptionsController`

- `GET /api/subscriptions/plans`
- `GET /api/subscriptions/current`
- `POST /api/subscriptions/checkout`
- `POST /api/subscriptions/iyzico/callback`
- `POST /api/subscriptions/{id:guid}/cancel`

#### `TeleCareController`

- `GET /api/telecare/patients`
- `GET /api/telecare/patients/{id:guid}`
- `POST /api/telecare/patients`
- `GET /api/telecare/doctors`
- `GET /api/telecare/doctors/{id:guid}`
- `POST /api/telecare/doctors`
- `GET /api/telecare/consultations`
- `GET /api/telecare/consultations/{id:guid}`
- `POST /api/telecare/consultations`
- `GET /api/telecare/devices`
- `GET /api/telecare/devices/{id:guid}`
- `POST /api/telecare/devices`
- `GET /api/telecare/measurements`
- `GET /api/telecare/measurements/{id:guid}`
- `POST /api/telecare/measurements`
- `GET /api/telecare/prescriptions`
- `GET /api/telecare/prescriptions/{id:guid}`
- `POST /api/telecare/prescriptions`
- `GET /api/telecare/reports`
- `GET /api/telecare/reports/{id:guid}`
- `POST /api/telecare/reports`
- `GET /api/telecare/analyses`
- `GET /api/telecare/analyses/{id:guid}`
- `POST /api/telecare/analyses`
- `POST /api/telecare/analyses/early-warning`
- `POST /api/telecare/analyses/clinical-handover`
- `POST /api/telecare/analyses/plain-language`
- `POST /api/telecare/analyses/symptom-timeline`
- `POST /api/telecare/analyses/visit-questions`
- `POST /api/telecare/analyses/cultural-symptom-interpretation`
- `POST /api/telecare/analyses/specialty-suggestions`
- `POST /api/telecare/analyses/pre-consultation-summary`
- `POST /api/telecare/analyses/generate`
- `GET /api/telecare/notifications`
- `GET /api/telecare/notifications/{id:guid}`
- `POST /api/telecare/notifications`
- `GET /api/telecare/chat-messages`
- `GET /api/telecare/chat-messages/{id:guid}`
- `POST /api/telecare/chat-messages`

#### `TeleCareMutationsController`

- `PUT /api/telecare/patients/{id:guid}`
- `DELETE /api/telecare/patients/{id:guid}`
- `PUT /api/telecare/doctors/{id:guid}`
- `DELETE /api/telecare/doctors/{id:guid}`
- `PUT /api/telecare/consultations/{id:guid}`
- `DELETE /api/telecare/consultations/{id:guid}`
- `PUT /api/telecare/devices/{id:guid}`
- `DELETE /api/telecare/devices/{id:guid}`
- `PUT /api/telecare/measurements/{id:guid}`
- `DELETE /api/telecare/measurements/{id:guid}`
- `PUT /api/telecare/prescriptions/{id:guid}`
- `DELETE /api/telecare/prescriptions/{id:guid}`
- `PUT /api/telecare/reports/{id:guid}`
- `POST /api/telecare/prescriptions/{id:guid}/sign`
- `GET /api/telecare/prescriptions/{id:guid}/signature`
- `POST /api/telecare/reports/{id:guid}/sign`
- `GET /api/telecare/reports/{id:guid}/signature`
- `DELETE /api/telecare/reports/{id:guid}`
- `PUT /api/telecare/analyses/{id:guid}`
- `DELETE /api/telecare/analyses/{id:guid}`
- `PUT /api/telecare/notifications/{id:guid}`
- `DELETE /api/telecare/notifications/{id:guid}`
- `PUT /api/telecare/chat-messages/{id:guid}`
- `DELETE /api/telecare/chat-messages/{id:guid}`

#### Controller dışı altyapı uçları

- `GET /health` — uygulama health check.
- `GET /metrics` — Prometheus metrics scrape.
- SignalR hub bağlantıları: `/hubs/consultation` ve `/hubs/emergency` (negotiate/transport uçları framework tarafından yönetilir).
- Swagger UI: `/swagger`; OpenAPI JSON: `/swagger/v1/swagger.json` (dokümantasyon uçlarıdır, iş API’si değildir).

### API dili ve liste sorguları

Tüm API uçları `Accept-Language: tr` veya `Accept-Language: en` başlığını kabul eder; varsayılan Türkçedir. Yanıtlar seçilen dili `Content-Language` başlığında bildirir. Rota talimatlarında `language=tr|en` sorgu parametresi başlık tercihini geçersiz kılabilir.

Koleksiyon döndüren GET uçlarında, uç kendi `page`/`pageSize` parametrelerini tanımlamıyorsa ortak liste sorguları kullanılabilir: `page` (1 tabanlı, varsayılan 1), `pageSize` (varsayılan 20, en fazla 100) ve `search` veya `filter` (büyük/küçük harfe duyarsız, üst düzey metin ve sayısal alanlarda arama). Örnek: `/api/telecare/patients?page=2&pageSize=10&search=ali`. Yanıt başlıkları `X-Total-Count`, `X-Page` ve `X-Page-Size` sayfalama bilgisini verir. Toplam, ilgili ucun yetkilendirme ve mevcut veri sınırlarından sonra döndürdüğü koleksiyon üzerinden hesaplanır; mevcut uçların kendi özel sayfalama davranışı değiştirilmez.

Hasta kendi açık çağrısına `POST /api/emergency/incidents/{id}/handoff-capsules` üzerinden `{"confirmed":true,"lifetimeMinutes":5}` göndererek 1–10 dakika geçerli, 256 bit rastgele bir belirteç oluşturabilir. Acil profil paylaşım izni etkin olmalıdır. Belirteç yalnızca oluşturma yanıtında gösterilir; sunucuda Redis anahtarı olarak belirtecin SHA-256 özeti tutulur. İstemci belirteçten QR veya bağlantı oluşturup görevliyle paylaşabilir.

Görevli, kimlik doğrulaması olmadan `POST /api/emergency/handoff-capsules/redeem` gövdesinde `{"token":"..."}` gönderir. Redis atomik tüketimi sayesinde belirteç yalnızca bir defa kullanılabilir. Kapsül hasta profili ve mevcut acil çağrı/konum bilgileriyle sınırlıdır; çağrı kapanırsa veya hasta paylaşım iznini geri çekerse kullanılamaz. Yanıt `no-store` ile işaretlenir; belirteç ve profil değerleri audit kaydına yazılmaz. Bu uç noktalar mevcut Redis bağlantısını gerektirir; Redis kapalıysa 503 döner.

#### 112 arama yardımı ve sinyalsiz acil aktarım — TeleTip Watch

TeleTip Watch'taki “112 Acil'i ara” düğmesi cihazın veya eşlenmiş telefonun 112 arama ekranını açar; aramayı kullanıcı ekrandan onaylar. Bu özellik 112 Acil Çağrı Merkezi'ne otomatik çağrı, konum veya sağlık verisi göndermez ve doğrudan kurum sistemi entegrasyonu değildir. TeleTip Watch'taki “Sinyalsiz acil çağrı başlat” düğmesi ise hasta JWT'si ve aktif çağrı UUID'sini kullanarak yukarıdaki tek kullanımlık kapsülü 5 dakika geçerli olarak çıkarır. Paket EncryptedSharedPreferences içinde tutulur; Android saati yakındaki BLE destekli TeleTip Watch cihazlarına GATT üzerinden yayınlar. Her atlama hop sayısını düşürür ve paket en fazla 5 dakika ile 4 hop içinde geçerli olur. İnternet erişimi olan bir TeleTip cihazı paketi `POST /api/emergency/handoff-capsules/redeem` uç noktasına aktarıp kapsülü tüketir. Başarılı veya süresi dolmuş/tüketilmiş paket cihaz kuyruğundan kaldırılır. Bu akış da 112'ye çağrı veya otomatik tanı göndermez; yalnızca hastanın açık onayını gerektiren acil devir bilgisini aktarır. Gerçek sistemler arası sevk/veri entegrasyonu için 112 Acil Çağrı Merkezi'nin yetkilendirilmiş teknik arayüzü, erişim onayı ve veri paylaşım protokolü gerekir.

#### Bakım toplantıları — `/api/care-conferences`

| Method | Path | Özet / erişim |
|---|---|---|
| GET | `/api/care-conferences` | Kullanıcının erişebildiği bakım toplantılarını listeler. |
| POST | `/api/care-conferences` | Doktorun yetkili olduğu hasta için bakım toplantısı oluşturur. |
| GET | `/api/care-conferences/{id}` | Toplantıyı; not, karar, görev ve katılımcılarıyla döndürür. |
| PUT | `/api/care-conferences/{id}/sharing-consent` | Hasta bu toplantı için çoklu doktor paylaşım iznini verir veya geri çeker. (Patient) |
| POST | `/api/care-conferences/{id}/participants` | Kurucu doktor hastaya erişimi olan başka bir doktoru davet eder; hasta izni gerekir. (Doctor) |
| POST | `/api/care-conferences/{id}/participants/accept` | Davet edilen doktor konsey katılımını kabul eder. (Doctor) |
| PUT | `/api/care-conferences/{id}/status` | Toplantıyı başlatır, tamamlar veya iptal eder; başlatıldığında hasta için bildirim kaydı oluşturur. |
| POST | `/api/care-conferences/{id}/notes` | Toplantıya katılımcının yazdığı notu ekler. |
| POST | `/api/care-conferences/{id}/decisions` | Toplantı kararını kaydeder. |
| POST | `/api/care-conferences/{id}/action-items` | Sorumlu ve son tarih içeren takip görevi oluşturur. |
| PUT | `/api/care-conferences/action-items/{id}/status` | Yetkili doktor takip görevinin durumunu günceller. |
| POST | `/api/care-conferences/{id}/ai-summary` | Not, karar ve ölçümlerden AI karar/takip özeti taslağı üretip kaydeder. |

#### DICOM — `/api/dicom`

| Method | Path | Özet / erişim |
|---|---|---|
| POST | `/api/dicom/upload` | DICOM dosyası yükler, başlık bilgilerini çıkarır ve kaydeder. |
| GET | `/api/dicom` | Kullanıcının erişebildiği DICOM çalışmalarını listeler. |
| GET | `/api/dicom/{id}` | DICOM metadata ve yetkili dosya bilgilerini döndürür. |
| PUT | `/api/dicom/{id}` | `ClinicalNotes` alanını günceller; kaynak DICOM dosyası ve metadata değişmez. |
| DELETE | `/api/dicom/{id}` | Çalışma kaydını geri alınabilir biçimde siler; radyoloji siparişine bağlı çalışma silinemez, dosya saklama alanında korunur. |
| GET | `/api/dicom/{id}/download` | Yetkili kullanıcının DICOM dosyasını indirir. |
| POST | `/api/dicom/{id}/analyze` | DICOM metadata bilgisini tanı koymayan AI analizine gönderir. |

#### Teleradyoloji — `/api/radiology` (DoctorOrPatient)

Teleradyoloji akışı DICOM çalışmasını radyoloji siparişi, radyolog ataması, rapor taslağı/final/amend durumu ve kritik sonuç kabulünü birleştirir.

| Method | Path | Özet / erişim |
|---|---|---|
| GET | `/api/radiology/orders` | Hastanın veya doktorun/radyologun erişebildiği siparişleri listeler. |
| GET | `/api/radiology/worklist` | Radyolog iş listesini bekleyen/atanan kritik öncelik sırasıyla döndürür. (Doctor) |
| POST | `/api/radiology/orders` | Yetkili doktorun DICOM çalışmasıyla radyoloji siparişi oluşturmasını sağlar. (Doctor) |
| PUT | `/api/radiology/orders/{id}` | Siparişi yalnızca oluşturan doktor günceller; yalnızca istenen/atanmış durumdayken. (Doctor) |
| DELETE | `/api/radiology/orders/{id}` | Siparişi iptal eder, denetim izi için silmez; raporu olan sipariş iptal edilemez. (Doctor) |
| GET | `/api/radiology/orders/{id}` | Yetkili kullanıcıya sipariş ayrıntısını döndürür. |
| POST | `/api/radiology/orders/{id}/assign` | İstenen doktorun siparişi radyoloğa atamasını sağlar. (Doctor) |
| POST | `/api/radiology/orders/{id}/start` | Atanan radyologun değerlendirmeyi başlatmasını sağlar. (Doctor) |
| POST | `/api/radiology/orders/{id}/complete` | Final veya ön raporu bulunan siparişi tamamlar. (Doctor) |
| GET | `/api/radiology/reports` | Hasta veya ilgili doktor/radyolog için raporları listeler. |
| POST | `/api/radiology/reports` | Atanan radyologun DICOM rapor taslağı oluşturmasını sağlar. (Doctor) |
| PUT | `/api/radiology/reports/{id}` | Radyolog taslak/ön raporu günceller; final rapor için amend endpoint'i kullanılır. (Doctor) |
| DELETE | `/api/radiology/reports/{id}` | Yalnızca imzalanmamış taslağı geri alınabilir biçimde siler. (Doctor) |
| GET | `/api/radiology/reports/{id}` | Yetkili kullanıcıya radyoloji raporunu döndürür. |
| POST | `/api/radiology/reports/{id}/preliminary` | Taslağı ön rapor durumuna geçirir. (Doctor) |
| POST | `/api/radiology/reports/{id}/sign` | Radyoloji raporunu final imzalı rapora dönüştürür; kritik raporda bildirim kaydı açar. (Doctor) |
| GET | `/api/radiology/reports/{id}/verify` | Final raporun bütünlük hashini ve imzalama bilgisini doğrular. |
| POST | `/api/radiology/reports/{id}/amend` | Final rapora düzeltme/amendman kaydı ekler. (Doctor) |
| POST | `/api/radiology/critical-results/{reportId}/acknowledge` | İsteyen doktorun kritik sonucu kabul etmesini kaydeder. (Doctor) |

Kritik sonuç raporu finalleştiğinde kritik bildirim kaydı oluşturulur. Bu raporların imzası kayıt bütünlüğü hashidir; gerçek hükmi e-imza veya PACS/RIS entegrasyonu değildir.

#### Gizlilik / KVKK — `/api/privacy` (DoctorOrPatient)

| Method | Path | Özet |
|---|---|---|
| GET | `/api/privacy/export` | Kullanıcının kendi profil ve ilişkili kişisel verilerini JSON olarak dışa aktarır. |
| POST | `/api/privacy/requests` | Erişim, düzeltme veya silme türünde kişisel veri başvurusu oluşturur. |
| POST | `/api/privacy/deletion-requests` | Kişisel verilerin silinmesi için başvuru oluşturur. |
| GET | `/api/privacy/requests` | Kullanıcının kendi KVKK başvurularını ve durumlarını listeler. |

#### Abonelik, ürün ve gösterge paneli

| Method | Path | Özet / erişim |
|---|---|---|
| GET | `/api/subscriptions/plans` | Aktif abonelik planlarını döndürür. (Anonim erişim) |
| GET | `/api/subscriptions/current` | Giriş yapan kullanıcının abonelik durumunu döndürür. (JWT) |
| POST | `/api/subscriptions/checkout` | Seçilen plan için Iyzico 3D Secure ödeme sayfasını başlatır. (JWT) |
| POST | `/api/subscriptions/iyzico/callback` | Iyzico ödeme sonucunu doğrular ve aboneliği aktifleştirir. (Ödeme sağlayıcısı callback’i) |
| POST | `/api/subscriptions/{id}/cancel` | Kullanıcının kendi aboneliğini iptal eder. (JWT) |
| GET | `/api/products` | Ürünleri listeler. (JWT) |
| GET | `/api/products/{id}` | Ürün ayrıntılarını döndürür. (JWT) |
| POST | `/api/products` | Yeni ürün oluşturur. (JWT) |
| PUT | `/api/products/{id}` | Ürün adı, açıklaması, fiyatı ve stok miktarını günceller. (JWT) |
| DELETE | `/api/products/{id}` | Ürünü geri alınabilir biçimde pasife alır. (JWT) |
| GET | `/api/dashboard/summary` | Yetkili kullanıcının toplantı, takip görevi, randevu ve acil durum özetini döndürür. (DoctorOrPatient) |
| POST | `/api/blockchain/health-records/{recordType}/{id}` | Sağlık kaydının güncel SHA-256 özetini blockchain’e ekler. (Doctor) |
| POST | `/api/blockchain/health-records/{recordType}/{id}/notarize` | Sağlık kaydının SHA-256 özetini blockchain’e ekler (geriye uyumlu adres). (Doctor) |
| PUT | `/api/blockchain/health-records/{recordType}/{id}` | Kaydın yeni özetini blockchain’de yeni sürüm olarak ekler; geçmiş sürümler korunur. (Doctor) |
| GET | `/api/blockchain/health-records/{recordType}/{id}` | Sağlık kaydının blockchain’deki güncel doğrulama durumunu getirir. (Doctor) |
| DELETE | `/api/blockchain/health-records/{recordType}/{id}` | Zincir kaydını silmez; değiştirilemez iptal işareti ekler. (Doctor) |

#### Sistem ve gerçek zamanlı bağlantılar

| Tür | Path | Özet |
|---|---|---|
| GET | `/health` | Uygulama ve yapılandırılmış bağımlılıkların sağlık durumunu döndürür. |
| GET | `/metrics` | Prometheus metriklerini sunar. |
| SignalR | `/hubs/consultation` | Görüşme sohbeti ve gerçek zamanlı iletişim hub’ı; yetkilendirme gerekir. |
| SignalR | `/hubs/emergency` | Acil çağrı ve canlı takip hub’ı; yetkilendirme gerekir. |
| Swagger UI | `/swagger` | API açıklamalarını ve etkileşimli istek arayüzünü açar. |


Abonelik planları aylık (`MONTHLY`, 299 TRY), 3 aylık (`QUARTERLY`, 799 TRY), 6 aylık (`SEMI_ANNUAL`, 1499 TRY) ve yıllık (`YEARLY`, 4999 TRY) sürelerdir. Planlar API'nin ilk plan sorgusunda veya checkout isteğinde veritabanına oluşturulur. `/api/subscriptions/checkout` şu gövdeyle çağrılır:

```json
{
  "planCode": "MONTHLY",
  "identityNumber": "11111111111",
  "address": "Örnek Mah. Örnek Sok. No:1",
  "city": "Istanbul",
  "zipCode": "34000"
}
```

Endpoint Iyzico Checkout Form başlatır ve yanıtındaki `paymentPageUrl` adresi kullanıcının 3D Secure ödeme sayfasına yönlendirilir. Callback `POST /api/subscriptions/iyzico/callback` olarak Iyzico tarafından çağrılır, ödeme tekrar Iyzico sunucusundan sorgulanır, tutar/basket kimliği doğrulanır ve başarılı işlem sonrası abonelik `Active` olur. Başarısız veya sahte callback aboneliği `Failed` yapar. Aktif abonelik varsa `409 Conflict` döner.

Iyzico sandbox veya production ayarlarını repo dışındaki User Secrets/ortam değişkenlerinde tanımlayın:

```powershell
dotnet user-secrets set "Iyzico:ApiKey" "<IYZICO-API-KEY>" --project ".\src\TeleTip.WebAPI\TeleTip.WebAPI.csproj"
dotnet user-secrets set "Iyzico:SecretKey" "<IYZICO-SECRET-KEY>" --project ".\src\TeleTip.WebAPI\TeleTip.WebAPI.csproj"
dotnet user-secrets set "Iyzico:BaseUrl" "https://sandbox-api.iyzipay.com" --project ".\src\TeleTip.WebAPI\TeleTip.WebAPI.csproj"
```

Production için Iyzico production BaseUrl ve callback’e ulaşabilen HTTPS domain’i kullanın. Callback URL API tarafından `{scheme}://{host}/api/subscriptions/iyzico/callback` şeklinde otomatik üretilir.

Chat geçmişi yalnızca görüşmenin atanmış doktoru veya hastası tarafından sorgulanabilir. `senderRole` (`Doctor`/`Patient`), `sentAfter` ve `sentBefore` (UTC ISO 8601) filtreleri desteklenir. `page` 1’den başlar; `pageSize` 1–100 arasındadır. Sonuçlar gönderim zamanına göre sıralanır ve `items`, `page`, `pageSize`, `totalCount` alanlarını içerir.

Örnek:

```text
GET /api/telecare/chat-messages?consultationId={guid}&senderRole=Doctor&sentAfter=2026-01-01T00:00:00Z&page=1&pageSize=20
```

`PUT` mevcut kaydı günceller; `DELETE` kaydı fiziksel olarak silmez, `IsDeleted`/`DeletedAt` alanlarını işaretler ve varsayılan sorgulardan gizler. Soft delete alanları için `AddSoftDeleteColumns` EF migration’ı eklenmiştir. Yetkilendirme kaynağa göre uygulanır: hastalar kendi profillerini güncelleyip silebilir; doktorlar kendi profillerini yönetebilir ve atanmış hastaya ait tıbbi kayıtları güncelleyebilir/silebilir; chat mesajını yalnızca gönderen düzenleyebilir veya silebilir. Ürün uçları giriş yapmış kullanıcı gerektirir.

Chat mesajı oluştururken yalnızca `consultationId` ve `message` gönderilir; gönderen kimliği ve rolü JWT’den alınır.

Mesaj gönderme isteği:

```http
POST /api/telecare/chat-messages
Content-Type: application/json
Authorization: Bearer <JWT>
```

```json
{
  "consultationId": "00000000-0000-0000-0000-000000000001",
  "message": "Merhaba, ölçüm sonuçlarımı paylaşmak istiyorum."
}
```

Geçmiş sorgusu `items`, `page`, `pageSize` ve `totalCount` alanları olan bir sayfa döndürür. Tarih filtreleri UTC ISO 8601 biçiminde gönderilmelidir; aralık başlangıç ve bitiş değerleri dahil edilir.

Örnek hasta oluşturma isteği:

```json
{
  "firstName": "Ali",
  "lastName": "Yılmaz",
  "dateOfBirth": "1990-01-15",
  "phoneNumber": "+90 555 000 00 00",
  "email": "ali@example.com"
}
```

## Görüntülü Görüşme ve Chat

Angular arayüzünde görüşme ayrıntı sayfasına gömülü canlı görüntülü görüşme paneli bulunur. Panel yalnızca görüşme "Devam ediyor" (durum 1) iken gösterilir; kamera ve mikrofon izni sayfa açılınca istenir. Doktor teklifi (offer) başlatır, hasta yanıtlar. Kendi görüntünüz ve diğer katılımcının görüntüsü yan yana görünür; mikrofon ve kamera ayrı ayrı açılıp kapatılabilir. Sinyalleşme aynı `/hubs/consultation` SignalR bağlantısı üzerinden yapılır. Panel şu an ICE sunucusu olarak sabit bir STUN adresi kullanır ve backend'in TURN ICE endpoint'ini henüz çağırmaz; bu nedenle TURN yapılandırılsa bile farklı ağlarda bağlantı kurulamayabilir.

Görüntülü görüşme test sayfası:

```text
https://localhost:7139/consultation.html
```

Gerekli işlemler:

1. API’yi çalıştırın.
2. İki farklı tarayıcı sekmesinde görüşme sayfasını açın.
3. Her iki sekmede aynı consultation GUID kullanın.
4. Atanmış doktorun ve hastanın kendi JWT token’ını girin. Token’daki `sub` ilgili doktor/hasta GUID’si, `role` ise `Doctor` veya `Patient` olmalıdır.
5. Kamera ve mikrofon izinlerini verin. Katılımcı rolü istemci seçiminden değil, doğrulanmış JWT claim’lerinden belirlenir.

SignalR hub adresi:

```text
/hubs/consultation
```

WebRTC medya akışı peer-to-peer çalışır. SignalR yalnızca signaling işlemlerini yapar:

- Offer
- Answer
- ICE Candidate
- Görüşmeye katılma/ayrılma
- Chat mesajları

### TURN server yapılandırması

Uygulama, TURN sunucusu ayarlandığında istemciye kısa ömürlü kimlik bilgileri sunar. TURN REST API/shared-secret doğrulamasını destekleyen Coturn benzeri bir sunucu kullanın; uzun ömürlü statik TURN kullanıcı adı/parolası kullanılmaz. Değerleri kaynak koda veya `appsettings.json` dosyasına koymayın:

```powershell
$env:Turn__Urls__0 = "turn:turn.example.com:3478"
$env:Turn__Urls__1 = "turns:turn.example.com:5349"
$env:Turn__SharedSecret = "TURN sunucusuyla paylaşılan gizli anahtar"
$env:Turn__CredentialTtlMinutes = "60"
```

Coturn tarafında `use-auth-secret` ve aynı shared secret yapılandırılmalıdır. API’deki `GET /api/telecare/ice-servers?consultationId={guid}` endpoint’i yalnızca ilgili görüşmenin doktoru/hastası için ICE sunucularını ve süresi dolan HMAC-SHA1 TURN REST kimlik bilgilerini döndürür. Kullanıcı adı, son kullanma Unix zamanını ve kullanıcı GUID’sini içerir; TURN sunucusu Coturn’un REST secret doğrulama yöntemiyle aynı secret’ı kullanmalıdır. `Turn:Urls` boş bırakılırsa TURN sunucusu yanıt listesine eklenmez. TURN ayarı yapılmadığında örnek istemci STUN ile çalışmayı dener; farklı ağlarda bağlantı garantisi vermez. Üretimde TLS, güvenlik duvarı, TURN kota/izleme ayarları ve düzenli secret rotasyonu ayrıca yapılandırılmalıdır. Secret’ı terminal geçmişine yazmayın; deployment secret store veya güvenli ortam değişkeni kullanın.

Görüşme sırasında chat mesajları veritabanına kaydedilir. Örnek sayfa, gönderen rolü ve zaman aralığı filtreleriyle geçmişi sayfalı olarak yükleyebilir.

## Blockchain

Blockchain entegrasyonu, sağlık kayıtlarının doğrulanabilir özetlerini saklar. Hassas hasta verileri blockchain’e gönderilmez.

Blockchain üzerinde yalnızca aşağıdaki bilgiler kullanılır:

- Sağlık kaydının SHA-256 özeti
- Kayıt kimliğinin özeti
- İşlem özeti (transaction hash)
- Blok numarası
- Kayıt zamanı

### Yerel Hardhat ağı

Yerel blockchain düğümünü başlatın:

```powershell
cd blockchain
npm install
npm run node
```

Düğüm çalışırken başka bir terminal açıp akıllı sözleşmeyi yerel ağa dağıtın:

```powershell
cd blockchain
npm run deploy:local
```

Akıllı sözleşme adresini ve imzalama için gereken özel anahtarı User Secrets ile kaydedin:

```powershell
dotnet user-secrets init --project .\src\TeleTip.WebAPI\TeleTip.WebAPI.csproj

dotnet user-secrets set "Blockchain:ContractAddress" "0x..." `
  --project .\src\TeleTip.WebAPI\TeleTip.WebAPI.csproj

dotnet user-secrets set "Blockchain:PrivateKey" "0x..." `
  --project .\src\TeleTip.WebAPI\TeleTip.WebAPI.csproj
```

Blockchain yapılandırma örneği:

```json
{
  "Blockchain": {
	"RpcUrl": "http://127.0.0.1:8545",
	"ChainId": 31337,
	"ContractAddress": "",
	"PrivateKey": ""
  }
}
```

Özel anahtarı hiçbir koşulda Git deposuna eklemeyin; gerçek anahtarları User Secrets veya güvenli bir gizli bilgi yöneticisinde saklayın.

## IoT ve AI

TeleTip, sağlık ölçümlerini `HealthMeasurement` modeli üzerinden saklar. Ölçüm kaynağı; akıllı saat, tansiyon cihazı, glikometre veya başka bir tıbbi cihaz olabilir.

Galaxy Watch 8 entegrasyonu için Wear OS Kotlin uygulaması ve MQTT tabanlı backend tüketicisi eklenmiştir. MQTT mesajları doğrulandıktan sonra tenant ve hasta bilgileriyle birlikte SQL Server’daki `HealthMeasurements` tablosuna kaydedilir.

#### Saatte sağlık paneli

TeleTip Watch'a kullanıcı izniyle Health Connect kayıtlarını gösteren sağlık paneli eklendi. Panel son 7 günlük nabız, adım, oksijen doygunluğu, tansiyon, kan şekeri, uyku ve beslenme verilerini kaynakta varsa görüntüler. Yeni nabız/adım/oksijen/tansiyon/glikoz kayıtları MQTT ile mevcut ölçüm modeline aktarılır; uyku ve beslenme özeti şimdilik saat ekranında kalır. İzin verilmemiş veya Health Connect sağlayıcısında bulunmayan alanlar “veri yok” olarak gösterilir.

Günlük uyku ve adım verisi varsa **TeleTip enerji tahmini** gösterilir. Bu, uyku/adım hedeflerinden türetilen basit ve tıbbi olmayan bir göstergedir; Samsung Energy Score'u kopyalamaz, klinik enerji/kalp sağlığı skoru veya tanı değildir.

Saat ekranındaki **Samsung EKG / tansiyon uygulamasını aç** düğmesi cihazda bulunan resmi Samsung sağlık uygulamasını açmayı dener. TeleTip EKG ölçmez veya EKG dalga formunu okuyup aktaramaz. EKG ve doğrudan tansiyon ölçümü Samsung Health Monitor'un bölge, model, kalibrasyon ve üretici uygunluk şartlarına bağlıdır. TeleTip tansiyon değerlerini ancak kullanıcı izniyle Health Connect'e daha önceden yazılmış kayıt olarak içe alabilir; uygulama kendi başına tansiyon ölçümü üretmez. İşitme testi de kalibre edilmiş donanım ve ayrı doğrulama gerektirdiğinden eklenmemiştir.

Ollama üzerinden çalışan yerel AI analiz motoru; hastanın son sağlık ölçümlerini (en fazla 100 kayıt) analiz eder ve sonucu veritabanındaki `AiAnalysis` kaydına ekler. `POST /api/telecare/analyses/generate` yalnızca doktor rolüne açıktır; doktorun hastaya atanmış olması ve isteğe bağlı görüşmenin aynı doktor/hastaya ait olması doğrulanır. İstek gövdesi:

```json
{
  "patientId": "00000000-0000-0000-0000-000000000002",
  "consultationId": null,
  "type": "General"
}
```

Desteklenen analiz türleri `General`, `RiskDetection`, `DoctorAlert`, `ClinicalHandover`, `PlainLanguageExplanation`, `SymptomTimeline`, `VisitQuestionPreparation`, `TeamMeetingSummary` ve `DicomMetadataReview` şeklindedir. Ek olarak `POST /api/telecare/analyses/clinical-handover`, `/plain-language`, `/symptom-timeline` ve `/visit-questions` uçları hasta ve isteğe bağlı görüşme kimliği alır; yetki kontrolünden sonra gerekli kayıtları sunucu tarafında toplar ve sonucu `AiAnalysis` tablosuna kaydeder. Hekimlerin acil durum profilini AI bağlamına ekleyebilmesi için hastanın profil paylaşım izni açık olmalıdır. Belirti zaman çizelgesi analizi yalnızca görüşme notu/mesajları ve acil durum olaylarında açıkça yazılanları listeler; yeni belirti günlüğü kayıtlarını veya ölçümlerden çıkarım yapılan belirtileri içermez. Bu analizler tanı/tedavi üretmez ve risk puanı oluşturmaz. Analiz sonucu ve diğer analiz kayıtları `GET /api/telecare/analyses/{id}` üzerinden, mevcut hasta erişim kurallarıyla alınır.

### Kişisel sağlık ölçüm sürekliliği

`GET /api/telecare/patients/{patientId}/measurement-continuity?windowDays=30` ölçümleri tür, birim ve cihaz kaynağına göre ayrı seriler halinde inceler. Her seri için günlük ölçüm sayısını, tipik ölçüm aralığını ve bu aralığın üç katını aşan olası boşlukları döndürür; en az dört gözlenen aralık yoksa sıklık tahmini üretmeyip geçmişin yetersiz olduğunu belirtir. Rapor en fazla 50.000 ölçümü işler ve sınıra ulaşıldığını yanıtta bildirir. Bu bir veri sürekliliği görünümüdür; cihaz arızasını kanıtlamaz ve klinik değerlendirme yapmaz.

### Cihazlar arası ölçüm karşılaştırması

`GET /api/telecare/patients/{patientId}/device-measurement-agreement?windowDays=30&matchWindowMinutes=10` farklı cihazların aynı hastaya ait, aynı tür ve birimdeki yakın zamanlı ölçümlerini karşılaştırır. Yanıt; karşılaştırılan cihaz çiftlerini, mutlak ve göreli farkı, medyan ve en yüksek gözlenen farkı içerir. En fazla 50.000 ölçüm sorgulanır ve en fazla 50.000 karşılaştırma değerlendirilir; sınır aşılırsa `AnalysisTruncated` belirtilir. Karşılaştırma bir cihazı doğru veya hatalı ilan etmez, klinik eşik kullanmaz ve otomatik sağlık kararı oluşturmaz.

### SMS ve e-posta bildirimleri

Randevu hatırlatmaları, bekleme listesi teklifleri, bakım konseyi davetleri, reçete/rapor oluşturulması ve DICOM yüklenmesi uygulama içi bildirim üretir. Hasta `GET /api/telecare/notifications/inbox/preferences` ile tercihlerini görüntüleyebilir; `PUT` ile `{ "emailEnabled": true, "smsEnabled": false }` gibi açık izin verebilir veya izni geri çekebilir. Her iki kanal varsayılan olarak kapalıdır. E-posta için hastanın profilinde geçerli e-posta, SMS için E.164 biçiminde telefon numarası bulunmalıdır.

E-posta SMTP üzerinden, varsayılan gönderen `yucelalicandan@hotmail.com` olacak şekilde gönderilir; SMS Twilio API'si üzerinden iletilir. Gönderen e-posta adresinin SMTP hesabında doğrulanmış olması ve sağlayıcı hesabının ileti göndermeye yetkili olması gerekir. Sağlayıcılar yapılandırılmadan tercihi açmak mümkün değildir. SMTP sunucusu/portu ve kimlik bilgileri ile Twilio hesap SID'si, token'ı ve gönderen numarası uygulama yapılandırmasında tanımlanmalıdır; parolaları depoya veya sohbete koymayın. Örnek User Secrets anahtarları: `ExternalNotifications:EmailEnabled`, `ExternalNotifications:SmtpHost`, `ExternalNotifications:SmtpPort`, `ExternalNotifications:SmtpUsername`, `ExternalNotifications:SmtpPassword`, `ExternalNotifications:SmsEnabled`, `ExternalNotifications:TwilioAccountSid`, `ExternalNotifications:TwilioAuthToken`, `ExternalNotifications:TwilioFromNumber`. Dış e-posta/SMS mesajlarında reçete, rapor, DICOM, hasta adı, tanı veya randevu ayrıntısı gönderilmez; kullanıcıya yalnızca TeleTip'te yeni bildirimi olduğu söylenir. Kayıtların tam içeriği mevcut kimlik doğrulamalı API üzerinden okunur. Sağlayıcı hatası loglanır; uygulama içi bildirim kaydı korunur.

### Beslenme ve uyku düzeni özeti

`POST /api/telecare/patients/{patientId}/routine-review` isteği `daysRepresented` (1–14), en fazla günlük 6 ve toplam 42 `meals` girdisi (`mealName`, isteğe bağlı `time` ve `description`), isteğe bağlı tipik uyku/uyanma saati, bildirilen uyku süresi/kalitesi, gece uyanma sayısı ve rutin notlarını kabul eder. Hastanın kendisi veya erişim yetkili doktor çağırabilir. Sonuç bildirilen verideki zaman örüntülerini ve eksikleri özetler; klinik beslenme değerlendirmesi, uyku bozukluğu tanısı, kalori/hedef hesabı, diyet veya tedavi önerisi değildir. Girdi ve yanıt bu endpoint tarafından kalıcı rutin kaydı olarak saklanmaz; yalnızca genel AI analiz geçmişine özet kaydı eklenir. Gerçek uygulamada Ollama servisi kullanılabilir olmalıdır.

### Doktor raporunu sade dille açıklama

Raporu yazan doktor `POST /api/telecare/reports/{id}/plain-language-explanation` ile kaynak rapora bağlı AI taslağı oluşturur. Taslak hasta tarafından okunamaz; doktor içeriği kontrol edip `POST /api/telecare/reports/{id}/plain-language-explanation/approve` çağrısıyla onayladıktan sonra hasta aynı GET uç noktasından okuyabilir. Kaynak raporun başlık ve içeriğinin SHA-256 özeti sürümle birlikte saklanır; bunlardan biri güncellenirse eski sadeleştirme hastaya sunulmaz ve yeni taslak/onay gerekir. AI yalnızca sadeleştirme önerir; anlam, belirsizlik, sayı, birim ve talimatları korumaya çalışır, yeni teşhis veya tedavi önerisi üretmez. Onaylı açıklama da orijinal raporun yerini almaz; hasta sorularını doktoruna yöneltmelidir.

### Hasta belirti günlüğü

Hasta `POST /api/telecare/patients/{patientId}/symptoms` ile kendi belirti bildirimini kaydeder. Gövde `symptom`, 1–10 aralığında `severity`, isteğe bağlı `notes` ve ISO-8601 `reportedAtUtc` alanlarını taşır. Hasta kendi kayıtlarını oluşturabilir, güncelleyebilir ve geri alınabilir biçimde silebilir; atanmış doktor kayıtları okuyabilir. Her kayda bağlı isteğe bağlı `episode-profile` hasta beyanı olarak başlangıç zamanı, süre (en fazla 7 gün), vücut bölgesi, olası tetikleyici, rahatlatan etken, eşlik eden belirtiler ve günlük aktivite etkisini yapılandırılmış alanlarda saklar. Alanların boş bırakılması desteklenir; `activityImpact` JSON'da `None`, `Mild`, `Moderate` veya `Severe` dizgelerinden biridir. Bu ayrıntılar klinisyen tarafından değerlendirilmek üzere sunulur ve sistem tarafından tanı veya nedensellik çıkarımı yapılmaz. Liste, özet, eğilim, takvim, sıklık, şiddet dağılımı ve CSV dışa aktarım sorguları en fazla 90 günlük aralığı destekler. `symptoms/consultation-brief`, her belirti kaydını önceki 1–24 saatte alınmış/gecikmiş olarak kaydedilen en yakın doz olayıyla ve ±1–720 dakikalık pencere içindeki her ölçüm türünün en yakın kaydıyla birleştirir. Yanıt kaynak kayıt kimliklerini, zaman farklarını, sayfalama ve kesilme göstergelerini içerir; atlanan dozları eşleştirmez, ölçüm eşikleri uygulamaz ve nedensellik/tedavi etkisi iddiasında bulunmaz. İlaç olayları veya ölçümler 2.000 kaydı aşarsa ilgili `...Truncated` alanı bunu belirtir. CSV formül enjeksiyonu karakterleri güvenli biçimde etkisizleştirilir. Özetler yalnızca hasta beyanlarını toplar; tanı, tedavi önerisi veya acil triyaj kararı üretmez.

### Kaynak bağlantılı sağlık zaman çizelgesi

`GET /api/telecare/patients/{patientId}/health-timeline?fromUtc=2026-12-01T00:00:00Z&toUtc=2026-12-07T00:00:00Z&page=1&pageSize=100` ölçüm, belirti günlüğü kaydı, bakım planı, doz günlüğü olayı, reçete, rapor, tele-tıp görüşmesi, AI analiz özeti ve acil durum olaylarını tek zaman sıralı yanıtta birleştirir. Her olay kendi kaynak türü ve kayıt kimliğini taşır; yanıt reçete talimatlarını, rapor içeriğini veya klinik notları topluca ifşa etmez. Aralık en fazla 90 gün, sayfa boyutu en fazla 200 ve her kaynak sorgusu en fazla 5.000 olayla sınırlıdır. Bu görünüm olaylar arasında neden-sonuç ilişkisi kurmaz.

### Ölçüm kaynağı ve bütünlük denetimi

`GET /api/telecare/patients/{patientId}/measurement-integrity?fromUtc=2026-12-01T00:00:00Z&toUtc=2026-12-07T00:00:00Z` teknik metadata üzerinden ölçüm kaynağı ve zaman tutarlılığı raporu verir. Aynı tür, birim, değer ve zaman damgasına sahip kayıtları olası birebir mükerrer olarak işaretler; cihaz kimliği olmayan, bulunamayan veya pasif cihazla ilişkilendirilmiş ölçümleri gösterir. Ayrıca ölçüm zamanının sunucu saatinden 5 dakikadan fazla ileride olması veya kaydın ölçümden 7 günden fazla sonra alınması gibi operasyonel işaretleri raporlar. Bunlar araştırma eşikleridir; geçerli saat farkı veya geriye dönük aktarım da bulgu oluşturabilir. En fazla 50.000 ölçüm ve 500 detay bulgusu işler; kayıtları değiştirmez ve klinik doğruluk iddiasında bulunmaz.

### FHIR R4 dışa aktarımı

`GET /api/telecare/patients/{patientId}/fhir-r4-bundle?fromUtc=2026-12-01T00:00:00Z&toUtc=2026-12-07T00:00:00Z` yetki kapsamındaki hastanın `Patient`, `Observation`, `Encounter`, `MedicationRequest` ve `DiagnosticReport` kaynaklarını FHIR R4 `Bundle` koleksiyonunda döndürür; içerik `application/fhir+json` türündedir. Tarih aralığı 90 günü aşamaz ve her kaynak türü en fazla 1.000 kayıt içerir. Kesilme olursa özel Bundle uzantısında bildirilir. Sistemde bulunmayan terminoloji kodları uydurulmaz; bilinmeyen reçete/rapor durumları `unknown` olarak dışa aktarılır. Bu endpoint bu kaynak türlerinin sınırlı eşlemesidir; tam FHIR sunucusu veya uygunluk sertifikası anlamına gelmez.

### Bakım toplantıları ve dashboard API

Doktor, hastaya yetkisi varsa `POST /api/care-conferences` ile bakım toplantısı oluşturabilir:

```json
{
  "patientId": "00000000-0000-0000-0000-000000000002",
  "title": "Bakım planı değerlendirmesi",
  "scheduledAt": "2026-12-10T09:00:00Z"
}
```

Toplantı kaydı `GET /api/care-conferences` ve `GET /api/care-conferences/{id}` uçlarından alınır. **Görüntülü toplantı:** Bakım toplantıları ekranındaki ayrıntı bölümünden hasta, kurucu doktor ve paylaşım izni açıkken daveti kabul eden doktorlar gerçek WebRTC ile görüntülü toplantıya katılabilir (katılımcı sayısı sınırlanmaz; mesh/peer-to-peer olduğu için çok büyük toplantılarda katılımcıların cihaz ve ağ kapasitesi belirleyicidir; medya sunucudan geçmez). Sinyalleşme `/hubs/care-conference` SignalR hub'ındadır (`JoinConference`, `SendSignal`); tamamlanmış veya iptal edilmiş toplantılara katılınamaz. Kamera/mikrofon izni ve HTTPS (localhost hariç) gerekir; TURN yapılandırılmadığı için kısıtlı ağlarda bağlantı kurulamayabilir. **Bildirimler:** Doktor davet edildiğinde ve kurucu doktor toplantıyı başlattığında hasta için bildirim kaydı oluşur; başlangıç bildirimi durum değişikliğiyle aynı veritabanı işleminde kaydedildiği için kaybolmaz ve bildirimler ekranında görünür. Push/e-posta gibi dış kanallara gönderim ayrıca denenir ve dış sağlayıcıya bağlı olduğu için teslimi garanti edilmez. Yetkili hasta ve doktorlar `POST /{id}/notes` ile not ekleyebilir; doktorlar `POST /{id}/decisions` ile karar, `POST /{id}/action-items` ile sorumlu doktoru ve isteğe bağlı son tarihi olan takip görevi ekleyebilir. Görev durumları `PUT /api/care-conferences/action-items/{taskId}/status` ile güncellenir; toplantı durumu `PUT /{id}/status` ile yönetilir. `POST /{id}/ai-summary` toplantı notu, karar, görev ve son ölçümlerden AI taslağı üretir; son onay ekip doktorundadır.

Dashboard istemcileri rol ve hasta erişim kapsamına göre `GET /api/dashboard/summary` çağırabilir. Yanıtta randevu/toplantı sayıları, açık ve geciken görevler, aktif acil olaylar ve son kayıtlar bulunur. Bu uçlar mevcut hasta-doktor erişim ilişkilerini uygular; dashboard tüm kullanıcıların verilerini döndürmez.

Yerel API çalışırken Ollama'yı `http://localhost:11434` adresinde başlatın, ardından modeli indirin ve API'yi çalıştırın:

```powershell
ollama pull qwen3:8b
dotnet run --project .\src\TeleTip.WebAPI\TeleTip.WebAPI.csproj
```

Farklı bir model veya Ollama adresi için `Ollama__Model` ve `Ollama__BaseUrl` ortam değişkenlerini kullanabilirsiniz. Compose ile isteğe bağlı AI servisini başlatmak için proje kökünde:

```powershell
docker compose --profile ai up -d
docker exec teletip-ollama ollama pull qwen3:8b
```

Compose yapılandırması API'yi `http://ollama:11434` adresine yönlendirir; model indirildikten sonra analiz endpoint'i kullanılabilir. Modelin indirilmesi ve çalıştırılması ciddi disk/RAM/CPU/GPU kaynağı gerektirebilir; servis varsayılan Compose profilinde kapalıdır.

Bu özellik klinik olarak doğrulanmış bir tanı veya puanlama sistemi değildir. Model çıktısı yalnızca karar desteği amaçlıdır ve doktor değerlendirmesinin yerine geçmez. Yalnızca atanmış doktorlar analiz başlatabilir; sağlık verileri yapılandırdığınız Ollama sunucusuna gönderilir. Sağlık verisi mevzuatı, erişim güvenliği ve model sağlayıcısı/veri saklama koşulları üretim kullanımından önce ayrıca değerlendirilmelidir.

## DICOM Görüntü Yönetimi

TeleTip, hasta bazında DICOM görüntü dosyalarının yüklenmesini, ayrıştırılmasını ve saklanmasını destekler. `POST /api/dicom/studies` uç noktası yetkili kullanıcı tarafından bir hasta ve DICOM dosyasıyla çağrılır; dosya sunucuda güvenli bir adla saklanır ve standart DICOM etiketleri `DicomStudy` kaydıyla ilişkilendirilir.

DICOM kaydı; hasta, yükleyen kullanıcı, kaynak dosya adı, saklama yolu, Study/Series/SOP Instance UID, modalite, çalışma tarihi, seri/çalışma açıklaması ve ayrıştırılan metadata bilgisini içerir. Yalnızca erişim yetkisi bulunan doktorlar ve hastalar kayıtları görüntüleyebilir. Desteklenen uçlar ve ayrıntılı kullanım Swagger arayüzünde bulunur.

DICOM dosyaları yalnızca dosya saklama alanında tutulur; hassas hasta verileri AI/Ollama veya blockchain'e otomatik olarak gönderilmez. Üretim ortamında dosya dizini, yedekleme, şifreleme, erişim denetimi ve veri saklama süresi ayrıca yapılandırılmalıdır. Bu modül klinik görüntüleme veya radyolojik teşhis sistemi değildir.

## Samsung Galaxy Watch 8 ve MQTT

Wear OS başlangıç uygulaması şu konumdadır:

```text
mobile/TeleTipWatch
```

Galaxy Watch 8 uygulaması Health Services üzerinden canlı nabız alır. Android Studio'dan `mobile/TeleTipWatch` projesini açıp `app` modülünü saate kurun. Saati Wi-Fi üzerinden erişebilen bir MQTT broker'a bağlayın; geliştirmede broker adresi `tcp://<broker-LAN-IP>:1883`, TLS broker'da `ssl://<broker-host>:8883` olabilir. Uygulamada broker adresini, tenant ID ve hasta UUID'sini girip önce MQTT bağlantısını kurun, ardından nabız ölçümünü başlatın. Android'in sensör izni sorusunu onaylayın ve canlı ölçüm süresince uygulamayı açık tutun. Ölçüm, her nabız örneğinde backend'e yayınlanır.

**Yeni sağlık paneli:** Saat uygulamasına, kullanıcının seçerek izin verdiği Health Connect kayıtlarından son 7 günlük nabız, adım, oksijen doygunluğu, tansiyon, kan şekeri, uyku ve beslenmeyi gösteren panel eklendi. Desteklenen ölçümler broker üzerinden mevcut backend'e aktarılır; uyku/beslenme özetleri cihazda gösterilir. İzin yoksa veya sağlık sağlayıcısı veriyi eşitlemiyorsa kayıt üretilmez. Uyku ve adım verilerinden hesaplanan TeleTip enerji tahmini resmi Samsung Energy Score ya da tıbbi/kalp skoru değildir. Samsung EKG/tansiyon uygulamasını açma kısayolu bulunur; gerçek EKG TeleTip tarafından ölçülmez veya içe aktarılmaz. Tansiyon yalnızca Health Connect'e yazılmış izinli kayıt olarak alınır.

**REST ile backend bağlantısı (MQTT'siz):** Saat uygulamasındaki **TELETİP HESABI** bölümüne sunucu adresi, e-posta ve hesap şifresi girilir (şifre en az 12 karakter olmalıdır). Akış şöyledir:

1. **Hesaba giriş yap:** `POST /api/auth/login` ile giriş yapılır; erişim anahtarı ve hasta kimliği (`userId`) saklanır, şifre alanı temizlenir.
2. **Saati sunucuya kaydet:** `POST /api/iot/devices` ile saat, ekrandaki **Cihaz kayıt kimliği** (`deviceId`) ile cihaz olarak kaydedilir. Aynı kimlik zaten varsa (409) saat “zaten kayıtlı” olarak gösterilir; plan kotası dolduysa 402 döner.
3. **Ölçüm gönderimi:** Giriş yapılmışsa canlı nabız/adım (`HealthMonitoringService`) ve Health Connect içe aktarımı ölçümleri `POST /api/iot/devices/{id}/measurements` ile gönderir. Giriş yapılmamışsa MQTT yolu kullanılır; REST modunda MQTT ayarı gerekmez.

**Saatin giriş bilgileri (yalnızca yerel geliştirme/test):** Saat, TeleTip'te kayıtlı bir **hasta (`Patient`) hesabıyla** giriş yapar; cihaz bu hastaya bağlanır ve ölçümler onun adına kaydedilir. Yerel testte kullanılan örnek hesap:

| Alan | Değer |
|------|-------|
| Sunucu adresi | `http://10.0.2.2:5270` (emülatör) veya gerçek saatte bilgisayarın LAN adresi |
| E-posta | `watch1542526593@test.local` |
| Hesap şifresi | `WatchTest!2345` |
| Kurum kodu (isteğe bağlı) | Boşsa varsayılan kurum (`tenant-1`) kullanılır |

Bu hesap yalnızca yerel veritabanında geliştirme için oluşturulmuştur; kendi hastanızı `POST /api/auth/register` (rol `Patient`) veya web arayüzündeki kayıt ekranıyla oluşturup onun e-posta/şifresini kullanabilirsiniz. Şifre en az 12 karakter olmalıdır. Üretimde bu örnek hesabı kullanmayın ve şifreleri README'ye yazmayın.

**MQTT adresi nereden bulunur?** MQTT yalnızca giriş yapmadan kullanılan eski yoldur; REST ile giriş yaptıysanız MQTT alanı gerekmez. Adres, kendi kurduğunuz broker'ındır (projede sabit adres yoktur): backend ayarı `src/TeleTip.WebAPI/appsettings.json` içindeki `Mqtt` bölümünde (`Host: 127.0.0.1`, `Port: 1883`), broker ise `docker-compose.yml` ile çalışan Mosquitto'dur (`docker/mosquitto/mosquitto.conf`, `listener 1883 0.0.0.0`). Saat uygulamasına yazılacak adres:

| Ortam | Broker adresi |
|-------|---------------|
| Android emülatörü | `tcp://10.0.2.2:1883` |
| Gerçek saat (aynı Wi-Fi) | `tcp://<bilgisayarın LAN IP'si>:1883` (IP'yi `ipconfig` ile bulun) |
| TLS broker | `ssl://<broker-host>:8883` |

`127.0.0.1` / `localhost` yazmayın; saat bunu kendi cihazı sanır ve bilgisayara ulaşamaz.

Android emülatöründe sunucu adresi `http://10.0.2.2:5270`'tir (geliştirme için manifestte `usesCleartextTraffic` açıktır; üretimde HTTPS kullanın). Saatte yazı yazmak zor olduğundan **yalnızca debug derlemede** uygulama `adb` extra'larıyla otomatik giriş yapıp saati kaydedebilir:

```powershell
adb -s emulator-5554 shell am start -n com.teletip.watch/.MainActivity --es debug_email <e-posta> --es debug_password '<sifre>'
```

Video izleme ve telefon eşlik modülü (`phone`) kaldırılmıştır; saat uygulaması yalnızca sağlık, acil durum ve hesap/sunucu bağlantısı özelliklerini içerir. Arayüz yenilenmiştir ve “Ali Can YÜCEL tarafından yazılmıştır” notu başlığın altında yer alır.

> `127.0.0.1` veya `localhost` saatten erişilebilen broker adresi değildir; broker'ın LAN adresini kullanın. MQTT broker erişim bilgileri uygulama ekranından girilebilir. Sağlık verisini gerçek ortamda yalnızca TLS ve kimlik doğrulamalı bir broker üzerinden gönderin.

Backend, Mosquitto MQTT broker üzerinden aşağıdaki topic filtresini dinler:

```text
teletip/tenants/+/patients/+/devices/+/measurements
```

Kayıtlı ve aktif cihaz, kendi cihaz UUID'sini MQTT kullanıcı adı olarak kullanarak şu topic'e yayın yapar:

```text
teletip/tenants/{tenantId}/patients/{patientId}/devices/{deviceId}/measurements
```

Tenant kapsamı kullanıcı tarafından gönderilen bir başlıktan alınmaz; JWT sağlayıcısı her erişim token'ına tam olarak bir imzalı ve yetkili `tenant_id` claim'i koymalıdır. Broker ACL'si her cihaz hesabının yalnızca kullanıcı adıyla eşleşen `{deviceId}` topic segmentine yazmasına izin verir; `teletip-api` hesabı yalnızca ölçümleri okuyabilir. Backend topic'teki tenant/hasta/cihaz eşleşmesini ve cihazın aktif kaydını ayrıca doğrular.

Örnek MQTT payload:

```json
{
  "deviceId": "00000000-0000-0000-0000-000000000001",
  "type": "HeartRate",
  "value": 72,
  "unit": "bpm",
  "measuredAt": "2026-01-01T12:00:00Z",
  "source": "Samsung Galaxy Watch 8"
}
```

MQTT yapılandırması:

```json
{
  "Mqtt": {
	"Host": "127.0.0.1",
	"Port": 1883,
	"ClientId": "teletip-api",
	"Username": "",
	"Password": "",
	"TopicFilter": "teletip/tenants/+/patients/+/devices/+/measurements"
  }
}
```

Local broker’ı başlatmak ve API’yi çalıştırmak için:

```powershell
docker compose up -d mosquitto
dotnet run --project .\src\TeleTip.WebAPI\TeleTip.WebAPI.csproj
```

MQTT tüketicisi aşağıdaki dosyada bulunur:

```text
src/TeleTip.Infrastructure/Messaging/Mqtt/GalaxyWatchMqttConsumer.cs
```

### Linux IoT gateway

Linux tabanlı bir cihaz (ör. Raspberry Pi veya Linux gateway), yerel sensör uygulamasından aldığı ölçümü aşağıdaki MQTT istemcisiyle TeleTip’e gönderebilir. Bu entegrasyon MQTT aktarımını sağlar; belirli sensörlerin Linux sürücüsü veya donanım bağlantısı projeye dahil değildir. Sensör uygulaması ölçüm okuduğunda istemciyi çağırmalıdır.

İstemci dosyaları `linux/iot-gateway` altındadır. Linux cihazda Python 3 ve erişilebilir bir MQTT broker gerekir:

```bash
cd linux/iot-gateway
python3 -m venv .venv
. .venv/bin/activate
pip install -r requirements.txt
```

Broker adresini ve varsa kimlik bilgilerini ortam değişkenleriyle ayarlayın:

```bash
export TELETIP_MQTT_HOST=192.168.1.10
export TELETIP_MQTT_PORT=1883
# Gerekliyse broker hesabı:
export TELETIP_MQTT_USERNAME=linux-device
export TELETIP_MQTT_PASSWORD='your-device-password'
# TLS kullanılıyorsa broker CA sertifikası:
export TELETIP_MQTT_TLS_CA=/etc/ssl/certs/mqtt-ca.crt
```

Örnek ölçüm gönderimi:

```bash
python teletip_mqtt_publisher.py \
  --tenant tenant-1 \
  --patient 00000000-0000-0000-0000-000000000002 \
  --device 00000000-0000-0000-0000-000000000003 \
  --type HeartRate \
  --value 72 \
  --unit bpm
```

İstemci UUID biçimindeki hasta ve cihaz kimliklerini doğrular, ölçüm değerini MQTT QoS 1 ile yayınlar ve broker onayı gelmezse hata döndürür. Desteklenen ölçüm türleri: `HeartRate`, `BloodPressure`, `BloodGlucose`, `OxygenSaturation`, `BodyTemperature`, `Steps`. Tarih verilmezse UTC zamanı kullanılır; cihazın ölçüm zamanını belirtmek için `--measured-at 2026-11-16T14:30:00Z` kullanılabilir.

Docker Compose ile geliştirici ortamında broker’ı başlatmak için proje kökünde `docker compose up -d mosquitto` çalıştırın. Mesajları veritabanına kaydetmek için TeleTip API’nin de çalışıyor olması gerekir; host üzerinde çalışan API için MQTT host ayarı `127.0.0.1` olmalı, container içindeki API ise Compose’un `mosquitto` servis adını kullanır. Linux cihazdan erişim için `TELETIP_MQTT_HOST` değerine Docker’ın çalıştığı makinenin LAN IP adresini yazın. Mevcut geliştirme Mosquitto yapılandırması anonim erişime açıktır; internete veya güvenilmeyen bir ağa açmayın. Gerçek sağlık verisi taşıyan üretim ortamında TLS, cihaz başına kullanıcı/şifre ve topic yetkilendirmesi zorunludur.

### Sağlık verisi ve cihaz kısıtları

- Uzun ölçüm oturumu kullanıcı tarafından başlatılır; `ExerciseClient` bir health foreground service içinde çalışır, devam eden bildirimi gösterir ve nabız ile cihaz destekliyorsa adımları MQTT QoS 1 ile gönderir. Gerçek arka plan ve Galaxy Watch 8 doğrulaması bağlı cihaz, izin verilmiş broker ve çalışan API gerektirir.
- Adımlar `Steps` olarak kaydedilir. Bu enum'a eklenen yeni değer mevcut ölçüm türlerinin sayısal değerlerini değiştirmez.
- Uygulamadaki sağlık paneli, kullanıcı izin verirse Health Connect üzerinden son 7 günlük nabız, adım, oksijen doygunluğu, tansiyon, kan şekeri, uyku ve beslenme kayıtlarını okur. Nabız, adım, oksijen, tansiyon ve kan şekeri MQTT ile mevcut ölçüm modeline aktarılır; uyku/beslenme özeti panelde gösterilir, backend'e ayrı kayıt türleri olarak gönderilmez.
- Saatin Health Services oturumu desteklenen cihazlarda canlı nabız ve adım sağlar. Geçmiş kayıtlar için Health Connect gerekir; veri sağlayıcının önceden Health Connect'e yazmış olması gerekir. İzin verilmeyen veya sağlayıcıda bulunmayan veriler panelde “veri yok” olarak gösterilir.
- Tansiyon ve glikoz Galaxy Watch sensörlerinden doğrudan okunmaz. Uygulama, kullanıcının izin verdiği Health Connect kaynaklarındaki `BloodPressureRecord` ve `BloodGlucoseRecord` kayıtlarını alabilir. Tansiyon sistolik/diastolik değerleri mevcut backend modelinde `mmHg_systolic` ve `mmHg_diastolic` birimleriyle ayrı kayıtlar olarak aktarılır.
- Paneldeki günlük rutin göstergesi yalnızca uyku/adım verilerinden hedeflere göre hesaplanan, tıbbi olmayan bir özet puanıdır; Samsung Energy Score veya kalp sağlığı skoru değildir. Kalp hastalığı riski/teşhisi çıkarmaz.
- EKG bu uygulamada ölçülmez. Galaxy Watch EKG ve tansiyon özellikleri Samsung Health Monitor, ülke uygunluğu, cihaz/uygulama desteği ve tansiyon için kalibrasyon gibi üretici ve mevzuat koşullarına bağlıdır; Health Connect genel bir canlı EKG sensör API'si sağlamaz. İşitme testi de kalibre edilmiş ses donanımı ve ayrı uygunluk doğrulaması gerektirdiği için bu uygulama tarafından yapılmaz.
- Health Connect verisinin `source` alanında kaynak uygulama paketi MQTT payload'ına eklenir. Mevcut backend entity'si bu alanı kalıcı olarak saklamaz. İçe aktarılan kayıt kimlikleri cihazda tutulur; tekrar içe aktarma aynı kaydı yeniden göndermez.
- Hasta, tenant, broker ve MQTT kullanıcı bilgileri uygulama ayarlarında saklanır; parola Android Keystore tabanlı şifreli tercihlerde tutulur. Gerçek sağlık verisi taşıyan production broker'da TLS, kullanıcı doğrulama, cihaz başına kimlik bilgileri ve topic yetkilendirmesi zorunludur.

Wear OS uygulamasında kullanılan temel izinler:

```text
android.permission.INTERNET
android.permission.BODY_SENSORS / android.permission.health.READ_HEART_RATE
android.permission.BODY_SENSORS_BACKGROUND (API 33-35, uzun oturum için)
android.permission.FOREGROUND_SERVICE_HEALTH
android.permission.ACTIVITY_RECOGNITION
Health Connect READ_HEART_RATE, READ_STEPS, READ_OXYGEN_SATURATION, READ_BLOOD_PRESSURE, READ_BLOOD_GLUCOSE, READ_SLEEP ve READ_NUTRITION (kullanıcıdan çalışma anında istenir)
```

#### Galaxy Watch 8 uçtan uca doğrulama

1. `mobile/TeleTipWatch` projesini Android Studio'da açın ve `:app:assembleDebug` görevini çalıştırın. APK `mobile/TeleTipWatch/app/build/outputs/apk/debug/app-debug.apk` konumuna yazılır.
2. APK'yı Wear OS 6 yüklü gerçek Galaxy Watch 8'e kurun. API ve MQTT broker'ı saatin erişebildiği bir ağ adresine açın; uygulamaya geçerli tenant ID, hasta UUID'si, broker ve gerekiyorsa kullanıcı bilgilerini girip **Ayarları kaydet**'e basın.
3. **MQTT bağlantısını test et** başarılı olmadan ölçümü başlatmayın. İlk çalıştırmada nabız, aktivite tanıma, bildirim ve arka plan sensör izinlerini verin.
4. **Nabız ve adım ölçümünü başlat** seçin. Sürekli bildirimin görünmesini doğrulayın, saati ekranı kapalı şekilde en az birkaç dakika kullanın ve ölçüm sırasında nabız sensörünün veri üretmesi için saati bileğe takın.
5. Broker'da `teletip/tenants/<tenant>/patients/<hasta-uuid>/measurements` konusunu izleyin (`mosquitto_sub -h <broker> -t 'teletip/tenants/+/patients/+/measurements' -v`). `HeartRate` ve cihaz adım verisini sağlıyorsa `Steps` JSON mesajlarının geldiğini; API/DB tarafında hasta ve cihazla ilişkilendirildiğini doğrulayın.
6. Bildirimdeki **Durdur** eylemini kullanıp yeni mesajların kesildiğini doğrulayın. Ölçüm sürerken saati yeniden başlatma veya bağlantıyı kesme gibi uzun süreli kararlılık kontrollerini ayrıca gerçekleştirin.
7. **Sağlık panelini yenile ve yeni kayıtları aktar** düğmesiyle Health Connect kayıt türleri için izin verin. Panel veriyi gösterir; yeni nabız, adım, oksijen doygunluğu, tansiyon ve kan şekeri ölçümleri yapılandırılmış broker'a aktarılır. Uyku/beslenme kayıtları ekranda özetlenir, ayrı telemetri türleri olarak gönderilmez. Kaynak uygulama/cihaz önce Health Connect'e kayıt yazmalıdır.
8. Samsung EKG veya tansiyon ölçüm desteği gereken cihazda resmi Samsung Health Monitor uygulamasını açın; uygulama bulunamazsa cihaz/ülke uygunluğunu ve kurulumunu kontrol edin. EKG TeleTip'e aktarılmaz. Tansiyon yalnızca Samsung/başka sağlayıcı tarafından Health Connect'e yazılan izinli kayıtlar üzerinden görüntülenip aktarılır.

> Bu kaynak ortamında Galaxy Watch 8 bağlı olmadığından gerçek sensör, ekran kapalı uzun oturum ve broker/API uçtan uca doğrulaması çalıştırılamadı. Derleme başarısı cihaz testi yerine geçmez.

> Geliştirme ortamındaki Mosquitto yapılandırması anonymous bağlantıya izin verir. Production ortamında TLS, kullanıcı doğrulama, cihaz bazlı kimlik bilgileri ve topic yetkilendirmesi zorunlu tutulmalıdır.

## Güvenlik

Test projesinde Doctor/Patient kimlik doğrulaması, tenant sınırları, TURN yapılandırması ve API erişim kontrolleri için otomatik güvenlik regresyon testleri bulunur. HTTP entegrasyon testleri kimlik doğrulamamış chat erişimini, sahte `X-Tenant-Id` başlığının tenant kapsamını değiştirememesini, hastanın başka kaydına erişmesini, doktorun atanmadığı görüşmenin chat geçmişine erişmesini ve sayfalı geçmişin görüşme kapsamını doğrular. Test auth şeması ve bellek içi veritabanı kullanılır; production JWT sağlayıcısını veya gerçek bir dağıtımı sınamaz.

Testleri çalıştırmak için:

```powershell
dotnet test .\tests\TeleTip.Tests\TeleTip.Tests.csproj --filter FullyQualifiedName~TeleCareSecurityIntegrationTests
```

API artık varsayılan bir JWT anahtarı içermez. Yerel çalıştırmada proje için User Secrets başlatıp sadece geliştirme makinesinde saklanan güçlü bir değer ayarlayın; gerçek anahtarı kaynak koda veya README'ye yazmayın:

```powershell
dotnet user-secrets init --project .\src\TeleTip.WebAPI\TeleTip.WebAPI.csproj
dotnet user-secrets set "Jwt:SecretKey" "<en-az-32-byte-rastgele-gelistirme-anahtari>" --project .\src\TeleTip.WebAPI\TeleTip.WebAPI.csproj
dotnet user-secrets set "Auth:TenantId" "tenant-1" --project .\src\TeleTip.WebAPI\TeleTip.WebAPI.csproj
dotnet user-secrets set "Auth:DoctorRegistrationKey" "<guclu-doktor-davet-anahtari>" --project .\src\TeleTip.WebAPI\TeleTip.WebAPI.csproj
dotnet user-secrets set "Auth:OperatorRegistrationKey" "<guclu-operator-davet-anahtari>" --project .\src\TeleTip.WebAPI\TeleTip.WebAPI.csproj
```

Repository düzeyinde ele alınan yüksek riskli bulgular:

- Tenant bağlamı artık `X-Tenant-Id` başlığından değil, JWT imzası doğrulandıktan sonra okunan tek `tenant_id` claim'inden alınır. Claim eksik/çelişkiliyse token reddedilir; tenant bilgisi yoksa veri sorguları hiçbir tenant kaydını döndürmez. Yeni kayıtlar oturum tenant'ına bağlanır ve farklı tenant'a ait açıkça işaretlenmiş kayıt ekleme reddedilir.
- Repodaki tahmin edilebilir JWT imza anahtarı kaldırıldı. API, `Jwt:SecretKey` en az 32 UTF-8 byte olmadığında başlamaz.
- NuGet taramasında görülen yüksek riskli AutoMapper ve `System.Security.Cryptography.Pkcs` paketleri kaldırıldı/yamalı sürüme yükseltildi. Son `dotnet list package --vulnerable --include-transitive` taramasında yüksek bulgu kalmadı; bir orta seviye OpenTelemetry bildirimi hâlâ mevcut.
- Tenant izolasyonu ve sahte header davranışı için entegrasyon regresyon testi eklendi.

Bu repository düzeltmeleri gerçek dağıtımda doğrulanmış güvenlik sertifikası değildir. **Bağımsız, yetkili ve kapsamı yazılı production penetrasyon testi henüz yapılmadı**; production öncesi test yapılmalı, kritik/yüksek bulgular giderilmeli ve bağımsız yeniden testle kapanış doğrulanmalıdır. Testte `tenant_id` claim'inin güvenilir kimlik sağlayıcısı tarafından kullanıcıya gerçekten yetki verilmiş tenant ile üretildiğini ayrıca doğrulayın. TenantId değeri boş olan mevcut veriler yeni filtrelerde görünmez; dağıtımdan önce veritabanı sahibi doğrulanmış bir sahiplik eşlemesiyle bu kayıtları tenant'lara atamalıdır. Kaynağı doğrulanmayan kayıtları otomatik olarak tek tenant'a bağlamayın.

- JWT authentication
- Controller seviyesinde `[Authorize]`
- SignalR hub seviyesinde `[Authorize]`
- Doktor/hasta rol politikaları ve JWT kimlik claim’leri
- Görüşme katılımcısı doğrulaması; chat geçmişi ve mesaj gönderiminde görüşme bazlı erişim kontrolü
- İmzalı JWT `tenant_id` claim'ine bağlı, tenant bilgisi yokken kapalı tenant query filter ve kayıt sahipliği ataması
- Hassas sağlık verisini blockchain’e göndermeme
- Private key’leri User Secrets/environment variable ile saklama
- HTTPS kullanımı

Production ortamında ayrıca şu önlemler alınmalıdır:

- Secret manager/environment üzerinden en az 32 UTF-8 byte güçlü `Jwt:SecretKey` sağlanması (uygulama bunu başlangıçta doğrular)
- JWT sağlayıcısının her erişim token'ına tek ve doğru `tenant_id` claim'i eklediğinin doğrulanması
- Refresh token mekanizması
- TURN sunucusunu production ortamında kurup TLS, kota ve erişim kurallarıyla güvenli yapılandırma
- Production öncesi henüz yapılmamış bağımsız, yetkili penetrasyon testi; kritik/yüksek bulguların giderilmesi ve yeniden test edilmesi
- Rate limiting ayarlarının gözden geçirilmesi
- CORS adreslerinin sadece güvenilir domain’lerle sınırlandırılması
- Secret manager kullanımı

### MQTT ve TURN production yapılandırması

`docker-compose.production.yml`, Mosquitto TLS listener'ını (8883), anonim erişimi kapalı broker'ı ve Coturn shared-secret TURN REST kimlik bilgisi ayarını kullanır. Önce güvenli secret/certificate dosyalarını sağlayın; gerçek secret, parola veya özel anahtarı repoya eklemeyin:

- `secrets/mosquitto/passwords`: `teletip-api` hesabı ve her cihaz UUID'si için Mosquitto parola dosyası. API ve cihaz hesapları için en az 32 karakterlik rastgele parolalar üretin. Mosquitto araçlarıyla dosyayı oluşturun (`mosquitto_passwd -c secrets/mosquitto/passwords teletip-api`) ve her cihazı ekleyin (`mosquitto_passwd secrets/mosquitto/passwords <device-uuid>`); cihaz hesabının kullanıcı adı kayıtlı cihaz UUID'si olmalıdır.
- `secrets/mosquitto/tls.crt` ve `secrets/mosquitto/tls.key`: `MQTT_HOST` ile eşleşen geçerli broker TLS sertifikası ve özel anahtarı.
- API reverse proxy'si dış HTTPS'yi sağlamalı; compose API portunu yalnızca loopback'e açar.
- `TURN_URL` değeri `turns:turn.example.com:5349?transport=tcp` biçiminde, sertifikası geçerli TURN sunucusuna işaret etmelidir. Coturn için `docker/coturn/turnserver.conf.example` şablonunu, `TURN_SHARED_SECRET` ile aynı güçlü secret, TLS sertifikaları, realm ve sunucuya özgü relay/IP ayarlarıyla tamamlayın.

Cihaz UUID'siyle broker hesabı oluşturulduktan ve tenant claim'i içeren geçerli JWT ile cihaz kaydedildikten sonra Galaxy Watch uygulamasına `ssl://<MQTT_HOST>:8883`, tenant/hasta UUID'leri, device UUID'si (username) ve cihaz parolasını girin. Uygulama parola varsa TLS olmayan bağlantıyı ve UUID ile eşleşmeyen kullanıcı adını reddeder. Üretim ortamını başlatın:

```powershell
docker compose -f .\docker-compose.production.yml up -d --build
```

Compose çalıştırmadan önce `TELETIP_SQLSERVER_CONNECTION`, `TELETIP_REDIS_CONNECTION`, `TELETIP_RABBITMQ_CONNECTION`, `TELETIP_JWT_SECRET`, `MQTT_HOST`, `MQTT_API_PASSWORD`, `TURN_URL`, `TURN_SHARED_SECRET` ve gerekiyorsa `TURN_CREDENTIAL_TTL_MINUTES` değerlerini secret manager/ortam üzerinden sağlayın. Bu yapılandırma dosyaları üretim dağıtımını tamamlamaz: gerçek sertifikalar, parola dosyası, Coturn kurulumu ve dış HTTPS reverse proxy'si operatör tarafından sağlanmalıdır.

Doktor/hasta rol politikaları ve görüşme katılımcısı bazlı erişim kontrolleri uygulanmıştır. Production’a geçmeden önce JWT sağlayıcısının `sub`, `role` ve kullanıcı için yetkili tenant'ı belirten tek `tenant_id` claim'ini doğru ürettiği doğrulanmalıdır.

## KVKK ve GDPR

TeleTip sağlık verisi işleyebilecek şekilde tasarlanmıştır. Sağlık verileri özel nitelikli kişisel veri kapsamına girebildiğinden, bu bölüm bir uyum beyanı veya hukuki görüş değildir. README’de mevzuattan söz edilmesi, uygulamanın ya da işletmecisinin KVKK veya GDPR’ye uygun olduğu anlamına gelmez. Türkiye’de gerçek kullanıcı verisiyle kullanımdan önce veri sorumlusu rolündeki kurumun; kullanım amacı, veri akışları, hukuki işleme şartları ve hizmet modeline göre uzman hukuk danışmanlığı alması gerekir.

Giriş yapmış hasta ve doktorlar için kişisel veri uçları mevcuttur:

- `GET /api/privacy/export`: Kullanıcının kendi verilerinin JSON kopyasını indirir. Hasta dışa aktarımına profil ve hasta ile ilişkilendirilmiş ölçüm, görüşme, reçete/rapor, AI analizi, mesaj, acil durum, DICOM metadata, bakım toplantısı, abonelik ve başvuru geçmişi dahil edilir. Doktor dışa aktarımı kendi profil, abonelik ve başvuru bilgilerini içerir; hastalara ait veriler diğer kişilerin verisi olduğundan bu yanıta eklenmez. Ödeme token’ı ve DICOM dosyasının kendisi/sunucudaki fiziksel dosya yolu dışa aktarılmaz.
- `POST /api/privacy/requests`: `Access`, `Correction` veya `Deletion` türünde bir başvuru kaydı oluşturur. Gövde örneği: `{ "type": "Correction", "details": "..." }`.
- `POST /api/privacy/deletion-requests`: Silme talebi için kısayol; gövde `{ "details": "..." }`.
- `GET /api/privacy/requests`: Yalnızca giriş yapan kullanıcının başvuru kayıtlarını ve durumlarını listeler.

Başvuru uçları talebi kaydeder; veriyi otomatik olarak düzeltmez veya silmez. Başvurunun incelenmesi, yanıtlanması ve varsa silme işleminin uygulanması veri sorumlusu tarafından süreç ve mevzuat değerlendirmesiyle yürütülmelidir. Bu uçların varlığı KVKK uyumluluğu veya yasal sürelerin karşılandığı anlamına gelmez.

### Hangi mevzuat uygulanabilir?

- Türkiye’de kişisel veri işlenmesi bakımından 6698 sayılı Kişisel Verilerin Korunması Kanunu (KVKK) ve ilgili ikincil düzenlemeler değerlendirilmelidir. Sağlık verileri için KVKK’nın özel nitelikli kişisel verilere ilişkin güncel hükümleri ve sağlık hizmetlerine özgü mevzuat ayrıca incelenmelidir.
- GDPR Türkiye’deki her projeye otomatik olarak uygulanmaz. AB’de bir kuruluş bulunması veya AB’deki kişilere mal/hizmet sunulması ya da davranışlarının izlenmesi gibi GDPR’nin bölgesel kapsam koşulları varsa ayrıca uygulanabilir. Uygulanabilirlik somut iş modeline göre belirlenmelidir.
- TeleTip’in sağlık alanında kullanılması halinde KVKK/GDPR dışında sağlık hizmeti, uzaktan sağlık hizmeti ve tıbbi cihaz yazılımı mevzuatı gibi kurallar da gündeme gelebilir; bu README bunları değerlendirmez.

### Canlı kullanımdan önce tamamlanması gerekenler

1. **Roller, amaç ve hukuki şart:** Her veri akışı için veri sorumlusu/veri işleyen rolleri, amaç, veri kategorisi, alıcılar ve geçerli hukuki işleme şartı belirlenmelidir. Açık rıza her işleme için varsayılan veya tek hukuki dayanak değildir; gerekli olduğu yerde rıza belirli, bilgilendirilmiş ve geri alınabilir olmalıdır. Sağlık verisi işleme şartları güncel kanun metni ve somut sağlık hizmeti modeli üzerinden hukuk danışmanıyla doğrulanmalıdır.
2. **Aydınlatma ve hak talepleri:** Hasta, doktor ve cihaz kullanıcısı için anlaşılır aydınlatma metinleri; veri sahibinin başvuru, erişim, düzeltme, silme/yok etme veya kısıtlama taleplerini değerlendirecek doğrulanmış süreç ve sorumlu iletişim kanalı oluşturulmalıdır. GDPR’nin uygulandığı durumlarda GDPR kapsamındaki haklar ve başvuru süreleri de ele alınmalıdır.
3. **Saklama ve imha:** Her veri türü için mevzuata ve sağlık kayıtlarının saklama yükümlülüklerine uygun süre belirlenmeli; süre sonunda silme, yok etme veya anonimleştirme ve yedeklerden çıkarma prosedürleri tanımlanmalıdır. Hesabın silinmesi tıbbi kayıt saklama yükümlülüklerini kendiliğinden ortadan kaldırmaz.
4. **Güvenlik ve kayıtlar:** Yetki en az ayrıcalıkla sınırlandırılmalı; aktarım ve saklama şifrelemesi, anahtar yönetimi, erişim denetim kayıtları, yedekleme, zafiyet yönetimi ve olay müdahalesi üretim ortamında uygulanıp test edilmelidir. Log ve izleme sistemlerine hasta adı, sağlık ölçümü, MQTT payload’ı, token veya sır yazılmamalıdır.
5. **Tedarikçiler ve yurt dışı aktarım:** Bulut, hata izleme/telemetri, mesajlaşma, yedekleme, görüntülü görüşme ve blockchain sağlayıcılarının işlediği veriler ve veri konumları envanterlenmelidir. KVKK’nın güncel yurt dışına aktarım hükümleri ve GDPR uygulanıyorsa GDPR Bölüm V kapsamındaki şartlar, her aktarım için ayrıca değerlendirilmelidir.
6. **Etki ve bildirim süreçleri:** İşleme faaliyetine göre veri koruma etki değerlendirmesi ihtiyacı, kayıt yükümlülükleri (KVKK kapsamında VERBİS yükümlülüğü dahil, uygulanıyorsa), ihlal tespiti ve ilgili makamlara/kişilere bildirim prosedürleri belirlenmelidir. GDPR kapsamındaki ihlal bildirim süreleri ve istisnaları ayrıca gözetilmelidir.
7. **Blockchain:** Hash veya takma adlı kayıt, başka bilgilerle kişiyle ilişkilendirilebiliyorsa kişisel veri niteliğini koruyabilir. Sağlık verisi veya kişiyi belirlenebilir kılan veriler blockchain’e yazılmamalı; her türlü zincir üstü kayıt öncesi silme, saklama, yurt dışı aktarım ve geri döndürülemezlik etkileri hukuk ve güvenlik incelemesinden geçirilmelidir.

### TeleTip’in mevcut durumu

Bu repository bir yazılım temelidir; tek başına kurumsal uyum programı değildir. Kurumun veri sorumlusu bilgileri, amaç/hukuki şart envanteri, yayımlanmış aydınlatma ve gerekli rıza akışları, saklama-imha takvimi, veri sahibi talepleri, ihlal müdahalesi, tedarikçi sözleşmeleri ve yurt dışı aktarım değerlendirmesi bu dokümantasyondan sağlanmaz. Üretim ortamı, kullanıcı arayüzü, cihazlar ve dış hizmetlerle birlikte ayrıca tasarlanıp doğrulanmalıdır. Geliştirme Mosquitto yapılandırmasının anonim erişime açık olması nedeniyle gerçek sağlık verisiyle güvenli/uyumlu üretim kullanımı için uygun değildir.

### Resmî kaynaklar

- [6698 sayılı KVKK — Mevzuat Bilgi Sistemi](https://www.mevzuat.gov.tr/mevzuatmetin/1.5.6698.pdf)
- [Kişisel Verileri Koruma Kurumu — özel nitelikli kişisel verilerin işlenmesi](https://www.kvkk.gov.tr/)
- [GDPR (Regulation (EU) 2016/679) — EUR-Lex](https://eur-lex.europa.eu/eli/reg/2016/679/oj)

## Proje Yapısı

```text
TeleTip/
├── src/
│   ├── TeleTip.Domain/
│   ├── TeleTip.Application/
│   ├── TeleTip.Infrastructure/
│   └── TeleTip.WebAPI/
├── tests/
│   └── TeleTip.Tests/
├── blockchain/
│   ├── contracts/
│   ├── scripts/
│   ├── hardhat.config.cjs
│   └── package.json
├── docker-compose.yml
└── TeleTip.slnx
```

## Derleme ve Test

Solution’ı derlemek için:

```powershell
dotnet build
```

Testleri çalıştırmak için:

```powershell
dotnet test
```

## Test ve Codecov Coverage

Projede xUnit, FluentAssertions ve NSubstitute kullanılır. Unit testler domain entity’lerini, CQRS command/query handler’larını, validasyonları ve repository etkileşimlerini kapsar.

Testleri coverage raporuyla çalıştırmak için:

```powershell
dotnet test .\tests\TeleTip.Tests\TeleTip.Tests.csproj `
  --collect:"XPlat Code Coverage" `
  --results-directory .\TestResults
```

Komut sonucunda Cobertura formatında `coverage.cobertura.xml` dosyası oluşturulur. GitHub Actions bu dosyayı Codecov’a otomatik yükler.

**Son yerel ölçüm (9 Aralık 2026):** `TeleTip.Tests` projesindeki 192 testin tamamı geçti (0 başarısız, 0 atlandı). Cobertura raporunda satır kapsamı **%6,01** (2.810 / 46.772), dal kapsamı **%18,95** (932 / 4.917) olarak ölçüldü. Bu, yerel Coverlet raporunun ham sonucudur; Codecov yapılandırmasındaki hariç tutmalar uygulanmış Codecov sonucu değildir.

| Proje | Kapsanan satır | Satır kapsamı |
|---|---:|---:|
| TeleTip.Application | 216 / 805 | %26,83 |
| TeleTip.Domain | 1.077 / 1.865 | %57,75 |
| TeleTip.Infrastructure | 553 / 36.891 | %1,50 |
| TeleTip.WebAPI | 964 / 7.211 | %13,37 |

**Test kalitesi değerlendirmesi: %80 / 100.** Bu, testlerin anlamlı assertion’larını, davranış ve hata senaryolarını, izolasyonunu ve bakım kolaylığını inceleyen rubrik puanıdır; evrensel/nesnel bir ölçüm değildir. Boş bir test, bazı handler’larda zayıf doğrulama ve gerçek JWT akışının sınırlı uçtan uca testi puanı düşüren başlıca noktalardır. Bu puan coverage ile karıştırılmamalıdır: satır coverage’ı %6,01, test kalitesi puanı %80’dir.

Coverage ayarları `codecov.yml` dosyasında bulunur:

- Project coverage hedefi: `%70`
- Patch coverage hedefi: `%70`
- `tests/**`, `**/Migrations/**`, `**/Program.cs`, `**/wwwroot/**` ve `blockchain/**` kapsam dışıdır.

GitHub Actions workflow dosyası `.github/workflows/ci-cd.yml` içindedir. `master` dalına push/PR olduğunda çalışır; Actions sekmesinden `workflow_dispatch` ile elle de başlatılabilir. Başarısız build/test veya Docker yayımlama adımında `yucelalicandan@hotmail.com` adresine uyarı göndermek için GitHub deposunda **Settings → Secrets and variables → Actions** bölümüne şu secrets değerlerini ekleyin:

- `EMAIL_SMTP_USERNAME`: Hotmail/Outlook SMTP hesabı (gönderen adresi).
- `EMAIL_SMTP_PASSWORD`: Bu hesap için SMTP parolası veya sağlayıcının gerektirdiği uygulama parolası. Secret olarak ekleyin; repoya veya workflow dosyasına yazmayın.

Bildirim `smtp-mail.outlook.com:587` üzerinden TLS ile gönderilir. Secrets eklenmemişse workflow logunda uyarı görünür ve e-posta gönderilmez. SonarQube analiz adımları da yalnızca `SONAR_HOST_URL` ve `SONAR_TOKEN` secrets tanımlıysa çalışır.

### k6 HTTP yük testi

`k6/load-test.js` önce `/health` smoke kontrolü yapar; rol token’ları ve kaynak kimlikleri verildiğinde telecare, IoT, dashboard, bakım toplantısı, DICOM, gizlilik, abonelik, ürün ve acil durum API’lerinin salt-okunur uçlarını döngüsel olarak test eder. Kayıt kimliği isteyen uçlar için uygun GUID ortam değişkeni tanımlanmalıdır; tanımlanmayan fixture/rol nedeniyle atlanan uçlar k6 çıktısında bildirilir. Yanıt gövdeleri atılır; böylece kişisel/sağlık verileri test çıktısına dahil edilmez. Test veri oluşturmaz/değiştirmez, tenant için sahte header göndermez. Varsayılan hedef `https://localhost:7139` olup dış hedefler açıkça yetkilendirme onayı verilmeden reddedilir. Yalnızca kontrolünüzdeki yerel veya yetkili test ortamında çalıştırın; production üzerinde çalıştırmayın.

Windows PowerShell örneği (JWT’leri repoya koymayın):

```powershell
$env:BASE_URL = "https://localhost:7139"
$env:DOCTOR_TOKEN = "<atanmış hasta için Doctor JWT>"
$env:PATIENT_TOKEN = "<Patient JWT>"
$env:PATIENT_ID = "<GUID>"
$env:DOCTOR_ID = "<GUID>"
$env:CONSULTATION_ID = "<GUID>"
$env:DEVICE_ID = "<GUID>"
$env:MEASUREMENT_ID = "<GUID>"
k6 run --insecure-skip-tls-verify .\k6\load-test.js
```

İsteğe bağlı kaynak kimlikleri: `PRESCRIPTION_ID`, `REPORT_ID`, `ANALYSIS_ID`, `NOTIFICATION_ID`, `CHAT_MESSAGE_ID`, `CARE_CONFERENCE_ID`, `DICOM_STUDY_ID`, `RADIOLOGY_ORDER_ID`, `RADIOLOGY_REPORT_ID`, `PRODUCT_ID`, `INCIDENT_ID`. DICOM indirme testi için `INCLUDE_DICOM_DOWNLOAD=true`; acil durum profili/handoff raporlarının erişim audit kaydı üretmesini de test etmek için `INCLUDE_EMERGENCY_AUDIT_READS=true` verin. Health-only çalıştırmak için rol token’larını tanımlamayın. Yerel dışı testte `ALLOW_REMOTE_TARGET="I_HAVE_AUTHORIZATION"` gereklidir; geçerli test token’larını ve fixture GUID’lerini de aynı şekilde ayarlayın.

Yük profili en fazla 3 sanal kullanıcıya çıkar, istekler arasında bekler ve API’nin dakikadaki 100 istek limitinin altında kalacak şekilde tasarlanmıştır. `p(95)` yanıt süresi 1 saniyenin, istek/check hata oranları %1’in altında olmalıdır. Ölçüm yazma, acil çağrı oluşturma, ödeme, AI üretimi ve blockchain kayıt gibi yan etkili işlemler bilinçli olarak kapsam dışıdır; bunları yük testine dahil etmeden önce ayrı test verisi ve cleanup planı hazırlayın. k6 kurulum yönergeleri için [k6 dokümantasyonuna](https://grafana.com/docs/k6/latest/set-up/install-k6/) bakın.

Codecov upload işlemi için GitHub repository secrets bölümüne aşağıdaki secret eklenmelidir:

```text
CODECOV_TOKEN
```

Coverage raporu:

```text
https://codecov.io/gh/alicanyucel/TeleTip
```

## Teknopark / Teknokent Proje Tanıtımı

### Projenin Amacı

TeleTip; hastaların, doktorların ve sağlık kuruluşlarının uzaktan sağlık hizmetlerini güvenli ve düzenli şekilde yürütebilmesi amacıyla geliştirilen dijital sağlık platformudur. Proje; hasta ve doktor yönetimi, görüntülü görüşme, gerçek zamanlı mesajlaşma, IoT sağlık verileri, DICOM görüntüleri, yapay zekâ destekli analiz ve blockchain tabanlı kayıt doğrulama altyapılarını tek bir sistemde birleştirir.

TeleTip’in amacı yalnızca görüntülü görüşme sağlamak değildir. Hastaya ait sağlık ölçümlerinin farklı cihazlardan alınması, merkezi olarak saklanması, doktor tarafından incelenmesi ve gelecekte yapay zekâ ile analiz edilmesi hedeflenmektedir. Böylece özellikle kronik hastaların, yaşlıların ve düzenli takip gerektiren kişilerin sağlık süreçleri uzaktan izlenebilir hale getirilebilir.

### Çözülmek İstenen Problem

Geleneksel sağlık süreçlerinde evde yapılan ölçümler çoğu zaman manuel olarak kaydedilir veya doktora geç ulaştırılır. Hasta bilgileri, görüşme kayıtları, ölçümler, reçeteler ve raporlar farklı ortamlarda tutulabildiği için hastanın güncel durumunu bütünsel olarak değerlendirmek zorlaşır.

TeleTip aşağıdaki sorunları azaltmayı hedefler:

- Evde yapılan sağlık ölçümlerinin düzenli takip edilememesi.
- Doktorun hastanın güncel verilerine zamanında ulaşamaması.
- Hasta ve doktor iletişiminin farklı kanallara dağılması.
- Sağlık verilerinin farklı sistemlerde tutulması.
- Anormal ölçümlerin ve riskli değişimlerin geç fark edilmesi.
- Sağlık kuruluşlarının uzaktan takip süreçlerini merkezi olarak yönetememesi.
- Kırsal bölgelerde veya ulaşımın zor olduğu durumlarda sağlık hizmetine erişim güçlüğü.

### Hedef Kullanıcılar

**Hastalar:** Kişisel sağlık bilgilerini, ölçümlerini, reçetelerini ve raporlarını takip edebilir; doktorlarıyla görüntülü görüşme ve mesajlaşma yapabilir.

**Doktorlar:** Hastaların güncel sağlık ölçümlerini inceleyebilir, uzaktan görüşme yapabilir, mesajlaşabilir ve hastanın takip sürecini yönetebilir.

**Sağlık kuruluşları:** Hasta ve doktor süreçlerini kurum bazında yönetebilir, IoT cihazlarından gelen verileri merkezi olarak izleyebilir ve dijital sağlık hizmetleri sunabilir.

**Ar-Ge ekipleri:** Yetkilendirilmiş ve anonimleştirilmiş verilerle yapay zekâ, giyilebilir cihaz ve uzaktan hasta izleme senaryoları geliştirebilir.

### Temel Modüller

1. **Hasta ve doktor yönetimi:** Hasta, doktor ve sağlık kuruluşu kayıtlarının yönetilmesi.
2. **Telekonsültasyon:** Hasta ve doktorun uzaktan görüntülü görüşme yapması.
3. **Gerçek zamanlı chat:** SignalR ile anlık mesajlaşma ve görüşme iletişimi.
4. **WebRTC görüşme altyapısı:** Ses ve görüntünün peer-to-peer iletilmesi; SignalR’ın signaling işlemlerini yürütmesi.
5. **Sağlık ölçümleri:** Kalp atışı, tansiyon, glikoz, oksijen, sıcaklık ve benzeri verilerin standart modelde saklanması.
6. **IoT cihaz yönetimi:** Akıllı saat, tansiyon cihazı, glikometre ve benzeri cihazların sisteme bağlanabilmesi.
7. **Yapay zekâ analiz altyapısı:** Risk tespiti, trend analizi, uyarı ve risk skoru üretimine uygun yapı.
8. **DICOM görüntü yönetimi:** DICOM dosyalarının güvenli saklanması, metadata ayrıştırılması ve hasta ile ilişkilendirilmesi.
9. **Reçete, rapor ve bildirim yönetimi:** Sağlık sürecine ait ek kayıtların yönetilmesi.
10. **Blockchain doğrulama:** Sağlık verisinin kendisini paylaşmadan kayıt bütünlüğünün hash ile doğrulanması.

### Samsung Galaxy Watch 8 IoT Entegrasyonu

TeleTip’in Galaxy Watch 8 entegrasyonu, Wear OS üzerinde çalışan Kotlin uygulaması ile MQTT tabanlı backend tüketicisinden oluşur. Hedeflenen veri akışı şöyledir:

```text
Galaxy Watch 8 sensörleri
		↓
Samsung Health / Health Services SDK
		↓
Wear OS Kotlin uygulaması
		↓
MQTT broker / Mosquitto
		↓
TeleTip MQTT consumer
		↓
HealthMeasurements tablosu
		↓
Doktor ve sağlık uygulamaları
```

MQTT topic formatı:

```text
teletip/tenants/{tenantId}/patients/{patientId}/measurements
```

Örnek veri:

```json
{
  "deviceId": "00000000-0000-0000-0000-000000000001",
  "type": "HeartRate",
  "value": 72,
  "unit": "bpm",
  "measuredAt": "2026-01-01T12:00:00Z",
  "source": "Samsung Galaxy Watch 8"
}
```

Backend tarafındaki `GalaxyWatchMqttConsumer`, MQTT mesajının topic bilgisini doğrular, tenant ve hasta kimliğini ayırır, payload formatını kontrol eder ve geçerli ölçümü SQL Server’daki `HealthMeasurements` tablosuna kaydeder.

Wear OS başlangıç uygulaması:

```text
mobile/TeleTipWatch
```

MQTT backend kodu:

```text
src/TeleTip.Infrastructure/Messaging/Mqtt/GalaxyWatchMqttConsumer.cs
```

Local MQTT broker’ı başlatmak için:

```powershell
docker compose up -d mosquitto
```

### Sensör Verileri ve Teknik Kısıtlar

Wear OS uygulaması, kullanıcının başlattığı uzun süreli ölçüm oturumunda Health Services `ExerciseClient` kullanır. Sağlık foreground service'i ekran kapalıyken çalışmayı sürdürür, devam eden bildirim ve durdurma eylemi sunar; desteklenen nabız ve adım verilerini MQTT ile gönderir. Sensör türü ve kullanılabilirliği saat modeline ve Health Services yeteneklerine bağlıdır.

- Hasta/tenant yapılandırma ekranında broker, tenant ID, hasta UUID'si ve MQTT kimlik bilgileri ayarlanır; ayarlar cihazda saklanır ve parola şifreli tercihlerle korunur.
- Uygulama, broker bağlantısını test edebilir; README'deki Galaxy Watch 8 kontrol listesi gerçek saatten broker ve API'ye doğrulama adımlarını açıklar.
- Tansiyon ve glikoz saatten doğrudan ölçülmez. Kullanıcının Health Connect'e eşitleyen destekli harici cihazı/uygulaması varsa son 7 günlük kayıtlar istenen izinlerle içe aktarılabilir.
- Health Connect sağlayıcısı Wear OS cihazında bulunmuyorsa saatten bu kayıtlar okunamaz; harici cihazın telefon uygulaması veya üretici entegrasyonu gerekir.
- Tansiyon Health Connect ölçümündeki sistolik ve diyastolik değerleri backend'e ayrı `BloodPressure` kayıtları olarak iletilir.
- Health Services canlı ölçüm API'si geçmiş Samsung Health verilerini okumaz; harici tansiyon/glikoz kayıtları ayrı Health Connect akışından gelir.

### Teknik Mimari

**TeleTip.Domain:** Entity’ler, domain kuralları, result/error modelleri ve repository abstraction’ları.

**TeleTip.Application:** CQRS command/query yapıları, MediatR handler’ları, DTO’lar ve validasyonlar.

**TeleTip.Infrastructure:** EF Core, SQL Server, MQTTnet, Mosquitto bağlantısı, Redis, RabbitMQ, MassTransit ve blockchain entegrasyonları.

**TeleTip.WebAPI:** ASP.NET Core controller’ları, JWT, Swagger, SignalR hub’ları, WebRTC signaling ve health check endpoint’leri.

**TeleTip.Tests:** Domain, validasyon, handler ve repository testleri.

### Güvenlik ve Gizlilik

TeleTip sağlık verileri işlediği için güvenlik ve gizlilik proje tasarımının temel unsurlarıdır. JWT authentication, authorization, tenant bazlı veri ayrımı, HTTPS, MQTT payload doğrulaması ve hassas verilerin blockchain’e gönderilmemesi temel güvenlik yaklaşımını oluşturur.

Production ortamında MQTT için TLS, kullanıcı doğrulama, cihaz bazlı kimlik bilgileri, topic yetkilendirmesi ve sertifika yönetimi kullanılmalıdır. Geliştirme ortamındaki anonymous Mosquitto yapılandırması production için uygun değildir. Secret, JWT anahtarı ve blockchain private key değerleri source control’e yazılmamalı; User Secrets, environment variable veya güvenli secret manager kullanılmalıdır.

### Yenilikçi Yönler ve Katkı

TeleTip’in katkısı tek başına yeni bir algoritma veya klinik yöntem iddiasına değil; tele-sağlık iş akışlarını, cihaz verisini ve doktor denetimli yardımcı araçları aynı platformda bir araya getirmesine dayanır. Aşağıdaki maddeler projede uygulanmış yetenekleri ve teknik yaklaşımı özetler; klinik etkililik veya başka ürünlerden önce olma iddiası değildir.

- **Belirtiyi zaman bağlamıyla sunma:** Hastanın belirti günlüğünü, hastanın kaydettiği doz olayları ve yakın zamanlı ölçümlerle kaynak kayıtlarına kadar izlenebilir biçimde ilişkilendirir. Bu görünüm ilişki veya tedavi etkisi çıkarımı yapmaz.
- **Hastanın anlayabileceği rapor açıklaması:** Doktor raporuna bağlı sade dil taslağı üretir; hasta erişiminden önce raporu yazan doktorun onayı gerekir. Kaynak rapor değiştiğinde eski açıklama geçersiz sayılır.
- **Rutin öz-bildiriminin güvenli özeti:** Beslenme ve uyku kayıtlarındaki bildirilen örüntüleri ve eksik bilgileri özetler; tanı, risk puanı veya diyet/tedavi reçetesi üretmez.
- **Kaynak bağlantılı takip:** Ölçüm, belirti, doz olayı, bakım planı, görüşme ve diğer sağlık kayıtlarını kaynak kimlikleriyle zaman çizelgesinde birleştirir; teknik ölçüm bütünlüğü ve veri sürekliliği kontrolleri sağlar.
- **Giyilebilir cihaz entegrasyonu:** Desteklenen Health Services ve Health Connect akışlarını MQTT üzerinden backend’e taşır. Gerçek cihaz ve üretim ortamı doğrulaması ayrıca gereklidir.
- **Doktor denetimli yapay zekâ iş akışları:** Görüşme hazırlığı ve klinik devir gibi çıktıları taslak/özet olarak sunar; tanı veya otomatik tedavi kararı yerine geçmez.
- **Mahremiyet ve izlenebilirlik:** Tenant ve kaynak bazlı erişim kontrolleri ile sağlık kaydı bütünlük doğrulamasını birlikte ele alır; hassas sağlık içeriğini blockchain’e yazmaz.
- **Acil durum devir seçenekleri:** Açık hasta onayı, süre sınırı ve tek kullanımlık erişim ilkeleriyle uygulama içi devir akışları sunar; bu özellik dış 112/acil servis entegrasyonu değildir.

### Geliştirme Yol Haritası

#### Aşama 1 — Doktor kontrollü görüşme hazırlığı

- **Görüşme öncesi SOAP özeti:** Yaklaşan, planlanmış görüşme için kayıtlı ölçümler, izinli hasta profili, geçmiş görüşme notları/mesajları, raporlar, reçeteler ve acil durum kayıtlarından Türkçe SOAP taslağı üretir. Yalnızca atanan doktor çağırabilir; taslak imzalanmaz, tanı/tedavi kararı değildir ve doktor incelemesi olmadan tıbbi kayda dönüşmez.
- **Branş önerisi (ilk sürüm):** `POST /api/telecare/analyses/specialty-suggestions` hastanın belirttiği şikâyetlerden en fazla üç olası branş ve kısa gerekçe üretir. Tanı, aciliyet, tetkik veya tedavi önermez; randevu kararını hasta/doktor verir. Yalnızca yardımcı yönlendirmedir; klinik olarak doğrulanmış triyaj değildir.
- **Görüşme hazırlık kontrol listesi (ilk sürüm):** Atanmış doktor, kimlik doğrulama, hastanın güncel konumu, mahremiyet/konuşabilme, acil durum planını gözden geçirme, mevcut kayıtları inceleme ve ses/video bağlantısını kontrol etme maddelerini kaydedebilir. Kayıtlar sürümlüdür ve her gönderim geçmişte tutulur. Bu özellik hukuki onamın alındığını veya klinik kılavuz uygunluğunu kanıtlamaz.
- DICOM dosyası yükleme ve metadata incelemesi vardır; piksel seviyesinde radyoloji yorumu ayrı, doğrulanmış görüntüleme modeli ve klinik doğrulama gerektirir.

#### Aşama 2 — Erişilebilirlik ve bakım koordinasyonu

- SMS ile tek kullanımlık, süreli görüşme bağlantısı; yaşlı ve hareket kısıtlı kullanıcılar için adım adım sesli arayüz.
- Sesli randevu, kayıt yükleme ve sık sorulan sorular; kritik işlemlerde kullanıcıdan tekrar onay alma ve her zaman alternatif erişim sunma.
- **Çoklu branş sanal konsey (ilk sürüm):** Hasta her bakım toplantısı için paylaşım iznini verir/geri çeker; kurucu doktor yalnızca hastaya zaten erişimi bulunan başka doktorları davet edebilir. Davetli doktor kabul ettikten sonra not ekleyebilir. İzin geri çekilince ek doktorların erişimi kapanır. AI özeti mevcut toplantı notlarını taslak olarak birleştirir; klinik kararı, ilaç uzlaştırmasını veya reçete değişikliğini otomatik yapmaz.
- **Kültürel/tıbbi ifade desteği (ilk sürüm):** `POST /api/telecare/analyses/cultural-symptom-interpretation` hastanın özgün ifadesini saklayıp olası anlamları belirsiz olarak sunar ve doktor için netleştirme soruları üretir. Bu çağrıda diğer klinik kayıtlar modele gönderilmez; yorum klinik semptom/teşhis yerine geçmez.

#### Aşama 3 — Harici sağlık ve operasyon entegrasyonları

- Tetkik hazırlık desteği: yalnız doktorun onayladığı protokollerle olası tetkikleri listelemek; hastaya kendi başına test yaptırma talimatı veya tanı vermemek.
- Sigorta/provizyon bilgisi: yalnız sigorta şirketinin doğrulanmış API yanıtını ve kapsam koşullarını göstermek; API olmadan ödeme/karşılama garantisi vermemek.
- **Randevu hatırlatması ve manuel bekleme listesi (ilk sürüm):** Arka plan görevi her 5 dakikada bir çalışır ve 24 saat içindeki planlı görüşmeler için tek bir uygulama içi bildirim üretir; yeniden planlama/eski randevuyu iptal etme eski hatırlatmayı pasife alır. Hasta kendi uygunluk aralığı için bekleme listesine katılır, doktor adayı seçip saat teklif eder, hasta onaylayınca randevu oluşturulur. SMS gönderimi veya otomatik hasta seçimi yapılmaz.
- Eczane stok/geri ödeme entegrasyonu: canlı ve yetkili kaynak kullanmak; muadil değişikliğini yalnız reçete yazan doktorun onayına bırakmak.
- **Acil durum uygulama içi devir köprüsü:** Atanmış operatör `POST /api/emergency/incidents/{id}/share-handoff` çağrısında açıkça onay verirse ve hastanın acil profil paylaşım izni etkinse, en son hasta konumu ile izinli temel profili aktif olayın kimliği doğrulanmış katılımcılarına iletilir.
- **Tek kullanımlık acil durum erişim kapsülü:** Hasta, aktif acil çağrı için açık onayla 1–10 dakika geçerli belirteç üretir. Belirteç Redis'te özetiyle tutulur, atomik olarak bir kez tüketilir; hasta iznini geri çekerse veya olay kapanırsa paylaşım reddedilir. Bu, uygulama hesabı olmayan ilk müdahale görevlisine sınırlı özet vermek içindir; dış 112/acil servis entegrasyonu değildir.

#### Aşama 4 — Araştırma ve kurumsal öğrenme

- Ses biyobelirteçleri: yalnız açık rıza, temsil gücü olan klinik doğrulama, yanlılık/yanlış pozitif ölçümü ve mevzuat incelemesi sonrasında araştırma/prototip; depresyon, anksiyete veya solunum hastalığı tanısı olarak sunulmaz.
- Kurumsal klinik hafıza: açık yönetişim, amaçla sınırlı anonimleştirme, küçük grupları ifşa etmeyen istatistikler ve kurum/etik onayı; tedavi başarısı iddiaları doğrulanmış veri olmadan gösterilmez.

Tüm AI çıktıları yardımcı taslak niteliğindedir; tanı, reçete, sigorta garantisi, otomatik sevk veya doktor kararının yerine geçmez. Üretim öncesinde KVKK/sağlık verisi mevzuatı, aydınlatma ve açık rıza, saklama-silme politikaları, erişim denetimi, klinik güvenlik değerlendirmesi ve bağımsız güvenlik testi tamamlanmalıdır. Wear OS tarafındaki foreground sağlık oturumu, desteklenen MQTT telemetrisi ve Health Connect aktarımının gerçek Galaxy Watch 8/harici cihazlarla uçtan uca doğrulaması da ayrıca gereklidir.

### Mevcut Durum

Hazır olan başlıca altyapılar:

- .NET 10 Web API ve EF Core Code First.
- SQL Server veri altyapısı.
- CQRS, MediatR, JWT ve Swagger.
- SignalR chat ve WebRTC signaling.
- HealthMeasurement ve IoT device domain modelleri.
- MQTT backend consumer ve Mosquitto Docker yapılandırması.
- Wear OS Kotlin başlangıç uygulaması.
- Samsung Galaxy Watch 8 MQTT telemetrisi ve broker bağlantı testi.
- Health Services ile kullanıcı başlatmalı uzun süreli arka plan nabız/adım ölçüm servisi.
- Health Connect üzerinden izinli harici tansiyon ve glikoz kayıtlarını MQTT'ye aktarma.
- Wear OS hasta/tenant/broker yapılandırma ekranı; parola şifreli olarak saklanır.
- Redis, RabbitMQ, blockchain ve health check altyapıları.
- Bakım toplantısı API'si: yetkili doktorun toplantı açması, hasta/doktor notları, doktor kararları ve toplantı yaşam döngüsü.
- Sorumlu doktor ve son tarih içeren takip görevleri; atanan doktorun görev durumunu güncellemesi.
- Toplantı notu ve kararlarından doktor onayına sunulan AI özeti taslağı.
- Doktor/hasta erişim kapsamına göre randevu, toplantı, görev ve aktif acil olay özetini sunan `GET /api/dashboard/summary`.
- Bakım toplantısı ve görev tabloları için `AddCareConferences` EF Core migration'ı.
- **Bakım toplantılarında WebRTC görüntülü görüşme:** `/hubs/care-conference` SignalR hub'ı ile hasta, kurucu doktor ve daveti kabul eden doktorlar gerçek WebRTC ile görüntülü toplantıya katılır (çok katılımcılı mesh, katılımcı sayısı sınırlanmaz, medya peer-to-peer).
- **Toplantı bildirimleri:** Doktor daveti ve toplantı başlangıcında hasta için bildirim kaydı oluşur; başlangıç bildirimi durum değişikliğiyle aynı veritabanı işleminde saklanır. Dış kanal (push/e-posta) teslimi sağlayıcıya bağlıdır.
- **TR/EN dil paketi:** Tüm sayfalarda koyu tema düğmesinin solunda Türkçe/İngilizce seçici bulunur; seçim tarayıcıda saklanır.
- **Güvenli QR giriş iyileştirmeleri:** Daha büyük QR, zaman aşımı ve açıklayıcı hata mesajları, LAN için `npm run start:lan`.
- Unit test ve Codecov entegrasyonu.

Bakım toplantısı ve dashboard API'leri uygulama koduna ve migration'a eklidir; veritabanı migration'ı uygulama başlangıcında uygulanır. Çalışan uygulama yeni kodu almak için yeniden başlatılmalıdır. Gerçek Galaxy Watch 8 üzerinde sensör/MQTT uçtan uca ve uzun süreli çalışma testi henüz bu geliştirme ortamında yapılmadı; README'deki test adımlarına göre cihazda doğrulanmalıdır. Harici tansiyon/glikoz aktarımı, cihaz ve eşlikçi uygulamanın Health Connect'e kayıt sağlamasına bağlıdır. Production MQTT için TLS, cihaz kimlik doğrulaması ve topic yetkilendirmesi ayrıca yapılandırılmalıdır. Ollama motoru teknik olarak entegre edilmiştir; klinik doğrulama, model değerlendirmesi ve mevzuat uygunluğu ayrıca gereklidir.

### Sonuç

TeleTip; uzaktan sağlık hizmetleri, giyilebilir cihazlar, IoT veri toplama, görüntülü görüşme, gerçek zamanlı iletişim, yapay zekâ ve blockchain doğrulama teknolojilerini bir araya getiren genişletilebilir bir dijital sağlık platformudur.

Proje, doktor kararının yerine geçmeyi değil; sağlık profesyonellerinin hastaya ait güncel ve anlamlı verilere daha hızlı ulaşmasını sağlayan bir karar destek ve uzaktan takip altyapısı oluşturmayı amaçlar. Gerçek sensör verilerinin kullanıma alınması; ilgili SDK erişimi, cihaz izinleri, medikal cihaz uyumluluğu, güvenlik kontrolleri ve gerekli mevzuat süreçlerinin tamamlanmasına bağlıdır.

## Lisans

Bu proje, [`LICENSE`](LICENSE) dosyasındaki özel lisans koşullarına tabidir. Hak sahibi Aspark Innovations, hak sahibi adına belirtilen kişi Ali Can Yücel’dir. Önceden açık ve yazılı izin alınmadıkça projeyi kullanmak, kopyalamak, değiştirmek, dağıtmak veya başka bir ürüne dahil etmek yasaktır. Depoya erişim ya da kodu görüntüleyebilmek kullanım lisansı vermez. Üçüncü taraf bileşenler kendi lisanslarına tabidir.

Lisans metni bilgilendirme amaçlı bir taslaktır ve tek başına hak sahipliğini veya hukuki korumayı tesis etmez. Yayınlamadan önce şirketin kayıtlı tam unvanının, hak sahipliğinin ve Ali Can Yücel’in şirket adına izin verme yetkisinin sözleşmelerle doğrulanması; metnin Türkiye’de fikri mülkiyet alanında çalışan bir hukukçu tarafından incelenmesi önerilir.

## Durum

Hazır olan özellikler:

- .NET 10 Web API
- EF Core Code First
- SQL Server migration
- CQRS
- Swagger ve JWT Authorize
- SignalR chat
- WebRTC signaling
- Blockchain hash notarization
- IoT entity modeli
- Ollama tabanlı yerel AI analiz motoru ve doktor erişim kontrollü analiz API'si
- Redis ve RabbitMQ altyapısı
- Health checks
- MQTT tabanlı Galaxy Watch 8 telemetrisi ve uygulama içi broker bağlantı testi
- Health Services ile nabız ve cihaz destekliyorsa adım verisini MQTT'ye aktaran, bildirimli uzun süreli foreground ölçüm servisi
- Kullanıcı izniyle Health Connect'ten harici tansiyon/glikoz kayıtlarını MQTT'ye aktarma
- Wear OS hasta/tenant/broker yapılandırma ekranı ve şifreli parola saklama
- Doctor/Patient rol tabanlı yetkilendirme ve atanmış görüşme/hasta bazlı erişim kontrolleri
- Chat geçmişinde görüşme, gönderen rolü ve tarih aralığı filtreleri ile sayfalama
- TURN sunucusu için yapılandırma ve kısa ömürlü kimlik bilgisi üretimi
- Bakım toplantısı oluşturma/listeleme, katılımcı notları, doktor kararları ve toplantı durum yönetimi API'si
- Sorumlu doktor ve isteğe bağlı son tarihli takip görevleri; görev durumu ve tamamlanma zamanı takibi
- Toplantı notları/kararlarından AI toplantı özeti taslağı üretme (klinik karar yerine geçmez)
- `GET /api/dashboard/summary` ile rol ve hasta erişim kapsamına göre dashboard metrikleri ve son kayıtlar
- Bakım toplantısı veritabanı şeması ve `AddCareConferences` migration'ı
- Aylık, 3 aylık, 6 aylık ve yıllık planları içeren abonelik tabloları ve `AddSubscriptions` migration'ı
- Iyzico 3D Secure Checkout Form entegrasyonu, callback doğrulaması ve `AddIyzicoSubscriptionPayment` migration'ı

Doğrulanması veya tamamlanması gereken özellikler:

- Gerçek Galaxy Watch 8 üzerinde sensör/MQTT uçtan uca ve uzun süreli arka plan çalışma testi (cihaz bağlı olmadığı için henüz yapılmadı)
- Health Connect'e veri yazan destekli harici tansiyon/glikoz cihazlarıyla gerçek cihaz doğrulaması
- [x] Repository'de production Mosquitto TLS/ACL ve Coturn güvenlik yapılandırma şablonları hazırlandı; gerçek secret/sertifika ve deployment doğrulaması bekleniyor.
- [ ] Production MQTT broker ve TURN sunucusunun kurulması, geçerli sertifikalar/kimlik bilgileriyle uçtan uca doğrulanması
- [x] Repository incelemesi ve NuGet taramasında tespit edilen yüksek riskli tenant-header güveni, varsayılan JWT anahtarı ve paket bulguları giderildi; regresyon testleri eklendi.
- [ ] Production öncesi bağımsız penetrasyon testi ve kritik/yüksek bulguların giderilmesi (henüz yapılmadı; deployment üzerinde doğrulanmalı).
- Production blockchain ağına deployment
