# Kubernetes üzerinde TeleTip

TeleTip'in 250 soruluk kişilik eğilimleri öz değerlendirmesi ve API uçları için [proje rehberine](../../README.md#kişilik-eğilimleri-öz-değerlendirmesi) bakın. Bu değerlendirme, resmî NEO-PI-R envanteri değildir.

Canlı Yardım'daki yazılı ve sesli mesajlar, sesli yanıt ve yerel Ollama yapay zekâ sohbetinin gereksinimleri [Angular rehberinde](../../src/TeleTip.Angular/README.md#son-eklenen-özellikler) açıklanmıştır. Sohbet servisi yalnızca API konteynerinin erişebildiği loopback Ollama adresini kabul eder.

Bu manifestler Angular web uygulamasını ve .NET API'yi dağıtır. SQL Server, Redis, RabbitMQ, TLS kullanan MQTT broker'ı ve TURN servisinin harici olarak sağlanması gerekir.

## İmajları oluşturma

Bu komutları API `Dockerfile` dosyasını içeren `TeleTip` proje klasöründe çalıştırın. İmaj adlarını Kubernetes kümenizin erişebildiği imajlarla değiştirin veya yerel imajları yerel kümeye yükleyin.

Web imajını oluşturmadan önce `src/TeleTip.Angular/src/app/environments/environment.ts` dosyasındaki `apiUrl` değerini `/api` olarak ayarlayın. Böylece tarayıcı istekleri API'ye aynı kaynak üzerindeki Nginx vekil sunucusuyla ulaşır. Varsayılan `https://localhost:7139/api` adresi tarayıcının çalıştığı makineyi gösterir; `API_UPSTREAM` tek başına bu adresi değiştirmez.

```powershell
docker build -t teletip-api:local -f Dockerfile .
docker build -t teletip-web:local -f src\TeleTip.Angular\Dockerfile src\TeleTip.Angular
```

Uzak bir küme için her iki imajı bir imaj kayıt deposuna gönderin ve `api.yaml` ile `web.yaml` dosyalarındaki `image` değerlerini güncelleyin.

## Yapılandırma

1. `api-config.yaml` dosyasındaki `Auth__TenantId` ve `Mqtt__Host` değerlerini hedef ortama göre düzenleyin.
2. Ad alanını oluşturun:

   ```powershell
   kubectl apply -f deploy\kubernetes\namespace.yaml
   ```

3. Bir küme gizli bilgi yöneticisi veya `kubectl create secret generic` kullanarak `teletip` ad alanında `teletip-api-secrets` kaydını oluşturun. Gerekli anahtarlar:

   - `ConnectionStrings__SqlServer`
   - `ConnectionStrings__Redis`
   - `ConnectionStrings__RabbitMQ`
   - `Jwt__SecretKey` (en az 32 UTF-8 bayt), `Jwt__Issuer` ve `Jwt__Audience`
   - `SeedAdmin__Email` ve güçlü bir `SeedAdmin__Password` (yalnızca henüz kullanıcı hesabı yoksa kullanılır)
   - `Mqtt__Password` (en az 32 karakter)
   - `Turn__Urls__0` (`turns:` ile başlayan bir adres), `Turn__SharedSecret` (en az 32 UTF-8 bayt) ve `Turn__CredentialTtlMinutes` (1–60)

   Üretim ortamında başlatma için güvenli MQTT ve TURN yapılandırması gerekir. Kimlik bilgilerini bu depoya kaydetmeyin. Kubernetes Secret'ları varsayılan olarak base64 ile kodlanır; verilerin depoda şifrelenmesini etkinleştirin ve erişimi RBAC ile sınırlandırın veya harici bir gizli bilgi yöneticisi kullanın.

4. Kümede varsayılan bir `StorageClass` bulunduğunu doğrulayın veya `api.yaml` dosyasında `storageClassName` ve uygun kapasiteyi ayarlayın. PVC, yüklenen DICOM dosyalarını saklar; sağlık verilerine uygun, depoda şifreleme ve yedekleme sağlayan bir depolama alanı kullanın.

## Dağıtım ve erişim

```powershell
kubectl apply -f deploy\kubernetes\
kubectl get pods,services,pvc -n teletip
kubectl port-forward -n teletip service/teletip-web 8080:80
```

`http://localhost:8080` adresini açın. Web servisi varsayılan olarak yalnızca küme içinden erişilebilir. Dış erişim için uygulamayı açmadan önce TLS kullanan bir Ingress veya yük dengeleyici yapılandırın.

Uygulama veritabanı geçişlerini başlatma sırasında uyguladığı için API tek kopya ile çalışır ve `Recreate` güncelleme stratejisini kullanır. Hazır olma kontrolü SQL Server ve Redis sağlık kontrollerini içerir. API pod'ları değiştirildiğinde DICOM PVC'si bağlı kalmalıdır.
