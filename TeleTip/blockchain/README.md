# Yerel EVM kayıt doğrulaması

TeleTip'in 250 soruluk kişilik eğilimleri öz değerlendirmesi hakkında bilgi için [proje rehberine](../README.md#kişilik-eğilimleri-öz-değerlendirmesi) bakın. Bu değerlendirme, resmî NEO-PI-R envanteri değildir.

Canlı Yardım'daki yazılı ve sesli mesajlar, sesli yanıt ve yerel Ollama ile yapay zekâ sohbeti için [Angular rehberine](../src/TeleTip.Angular/README.md#son-eklenen-özellikler) bakın.

Uygulama, sağlık kayıtlarının yalnızca SHA-256 özetlerini blockchain üzerine kaydeder. Hassas sağlık verileri blockchain’e hiçbir zaman gönderilmez.

## Yerel Hardhat düğümünü başlatma

```powershell
cd blockchain
npm install
npm run node
```

Başka bir terminalde kayıt sözleşmesini dağıtın:

```powershell
cd blockchain
npm run deploy:local
```

Dağıtım adresini User Secrets veya ortam değişkeni kullanarak `Blockchain:ContractAddress` ayarına kopyalayın. `Blockchain:PrivateKey` ayarını sözleşmeyi dağıtan aynı hesaba ait anahtarla yapılandırın; kayıt ekleme veya iptal etme işlemlerini yalnızca sözleşme sahibi hesap yapabilir:

```powershell
dotnet user-secrets init --project .\src\TeleTip.WebAPI\TeleTip.WebAPI.csproj
dotnet user-secrets set "Blockchain:ContractAddress" "0x..." --project .\src\TeleTip.WebAPI\TeleTip.WebAPI.csproj
dotnet user-secrets set "Blockchain:PrivateKey" "0x..." --project .\src\TeleTip.WebAPI\TeleTip.WebAPI.csproj
```

API; doğrulama kaydı oluşturmayı ve yeni sürüm eklemeyi, kayıt türü ve kimliğine göre en güncel durumu okumayı ve kaydı iptal etmeyi destekler. Blockchain kayıtları fiziksel olarak güncellenemez veya silinemez: her güncelleme değiştirilemez yeni bir sürüm ekler; silme isteği ise iptal işareti ekleyerek tüm geçmişi korur. `IHealthRecordNotarizer`, veritabanındaki standart sağlık kaydının SHA-256 özetini hesaplar; hassas sağlık verileri blockchain’e gönderilmez.

Bu uç noktaları kullanmadan önce güncellenmiş sözleşmeyi yeni bir adrese dağıtın. `Blockchain:ContractAddress` ayarını bu yeni adresle güncelleyin. Daha önce dağıtılmış sözleşmeler değiştirilemez; yeni işlevleri kazanmazlar.
