# qlik-ifade-denetim

Qlik Sense (on-prem) app'lerindeki ifadeleri **veri yüklemeden** okur, ayrıştırır ve 53 kuralla denetler.
Her bulguda sorunlu parça, etkisi ve yapılacak iş yazar. Bulgular nesne, kural ve "modele taşınacak iş" bazında listelenir.
Uygulama yalnız okur; Qlik'te hiçbir şeyi değiştirmez.

![Nesne bazında bulgular](docs/01-nesneler.png)

## Hızlı başlangıç

```bash
git clone https://github.com/serhankaraer/qlik-ifade-denetim
cd qlik-ifade-denetim
# ya da tek dosyadan: node unbundle.js qlik-ifade-denetim.bundle.txt qlik-ifade-denetim

npm ci                   # lock dosyasındaki sürümler
npm test
npm run build

npm run start:demo       # Qlik olmadan, örnek veriyle: http://localhost:3300
                         # serhan / deneme (hepsi, ayar değiştirir), ekipa / deneme (yalnız Prod, Operasyon)
```

Node 20.11+.

## Qlik'e bağlama

1. `server/config/local.json` yazın (`default.json`'un üstüne birleşir, git'e ve bundle'a girmez):

```json
{
  "server": { "dataDir": "D:/qlik-ifade-denetim-veri" },
  "qlik": { "userDirectory": "SIRKET", "userId": "svc_qlik" },
  "ortamlar": [
    {
      "id": "prod", "ad": "Prod",
      "qlik": {
        "qrsUrl": "https://qlik-prod.sirket.local:4242",
        "engineUrl": "wss://qlik-prod.sirket.local:4747",
        "hubUrl": "https://qlik-prod.sirket.local",
        "certDir": "./certs/prod"
      }
    }
  ],
  "auth": {
    "mode": "ldap",
    "ldap": { "url": "ldaps://dc01.sirket.local:636", "domain": "SIRKET", "upnSuffix": "sirket.local", "baseDN": "DC=sirket,DC=local" },
    "session": { "secretFile": "D:/qlik-ifade-denetim-veri/oturum.key" }
  }
}
```

2. QMC > Certificates > Export ile alınan `root.pem`, `client.pem`, `client_key.pem` dosyalarını (şifresiz, platform-independent PEM) `certDir` klasörüne koyun. qlik-task-akis'te kullandıklarınız olur; burada 4242'ye ek olarak **4747** portuna da erişim gerekir.
3. Servis kullanıcısı bütün app'leri ve sayfaları görebilmeli (ör. `INTERNAL\sa_repository`). Section access'li app'lerde bu kullanıcı erişim tablosunda yoksa app açılmaz, listede "okunamadı" görünür.
4. Önce tek app ile deneyin:

```bash
npm run build
node baglanti-test.js prod "App adı"
```

Her adımı (QRS, veri modeli, app'i verisiz açma, denetim) ayrı ayrı TAMAM ya da HATA diye yazar.

5. `npm start`

`auth.mode` verilmezse `none`: giriş yoktur, herkes her şeyi görür ve ayarları değiştirir. `ldap` ile AD gruplarının göreceği ortam, stream ve app'ler `server/config/yetki.json` içindedir; `yonetici: true` olan gruplar kural ayarlarını değiştirir.

## Toplu tarama ve önbellek

- Sunucu app listesini QRS'ten `tarama.dakika` aralığıyla (varsayılan 5) okur. İlk okumadan sonra yalnız değişen kayıtlar istenir; 6 saatte bir bütün liste baştan okunur.
- **Yalnız değişen app açılır.** Sayfa, ana öğe ya da değişkenleri değişen app baştan okunur. Yalnız yüklemesi değişen app'in değişkenleri ve modeli yenilenir. Değişmeyen app'e gidilmez.
- Sonuçlar `<dataDir>/<ortam>/app/<id>.json` dosyalarında kalır; uygulama yeniden başlayınca app'ler tekrar okunmaz.
- **Kullanıcı istekleri Qlik'e gitmez**, ekran yalnız sunucudaki son okumayı gösterir.
- App bütün okumalarda `OpenDoc` çağrısının `qNoData` parametresiyle, veri belleğe alınmadan açılır. Okunamayan app 60 dakikada bir ya da değişince yeniden denenir.

| Ayar (`tarama`) | Ne yapar |
|---|---|
| `dakika` | Okuma aralığı. 0: yalnız açılışta |
| `paralel` | Aynı anda açılan app sayısı (varsayılan 2) |
| `streamler` / `haricStreamler` | Yalnız bu stream'ler / bunlar dışındakiler. Örnek: QVD üreten app'lerin stream'ini hariç tutun |
| `yayimlanmamis` | Yayımlanmamış app'ler de okunsun mu (varsayılan hayır) |
| `appler` | Stream'ine bakılmadan okunacak app id ya da adları. Tek app ile başlamak için `streamler`'e olmayan bir ad, buraya app'i yazın |

## Veri modeli

Tablo, alan ve satır sayıları app açılmadan `/v1/apps/<id>/data/metadata` adresinden okunur. Bu yol çalışmazsa D1'in tablolar arası kontrolü, D7, D8, E1 ve H1'in alan kontrolü çalışmaz; ekranda app'in üstünde yazar.
`qlik.modelOkuma`: `metadata` (varsayılan), `veriyle` (metadata okunamazsa app **veriyle** açılır; sunucuya yük bindirir), `kapali`.

## Ekran

- **Nesneler:** nesne başına bulgular. **Kurallar:** kural başına bulgular, etki ve aksiyon.
- **Modele taşınacaklar:** script'te yapılacak iş, taslak satırı ve bu işle sadeleşecek nesne sayısı. En çok nesneyi etkileyen önce gelir.
- **Bilinçli olarak işaretle:** bilerek böyle yazılmış bir ifade listeden ve sayılardan düşer; not, kişi ve zaman saklanır. İstenirse app'teki bütün aynı parçalara uygulanır. İfadenin o parçası değişirse bulgu yeniden görünür.
- **Kural ayarları:** kuralı kapatma, önemini değiştirme, sınırlar (kolon sayısı, satır sayısı, If kademesi gibi). Kaydedince app'ler Qlik'e gidilmeden yeniden denetlenir.
- **CSV indir:** app'in bütün bulguları.

![Modele taşınacaklar](docs/02-model.png)

## Kuralların çalışma biçimi

İfade önce ağaca çevrilir, kurallar ağaca bakar; metin araması yapılmaz. `$(vDegisken)` içeriği açılır, ekranda hem açılmış hem yazıldığı hali görünür. İfade uzunluğu kuralı yoktur.

Kural listesinde net olmayan yerlerde yapılan seçimler:

- **H3** (eşittirli değişken): ölçünün tamamı değişkense Kritik, bir parçasıysa Uyarı.
- **D7:** bir nesnede aynı ölçü tablosu ve aynı boyut için tek bulgu yazılır.
- **D8:** yalnız `Sum` ve distinct olmayan `Count` için; Min, Max, Avg'da yazılmaz.
- **F1:** yalnız tablo ve çubuk grafikte. **F2:** `Before` ve `After` da dahil.
- **G2:** düz `Sum(Alan)` tekrarları yazılmaz.
- **A8:** yalnız seçici bir alan ise.

Önerilen ifadeler taslaktır; uygulamadan önce eski ve yeni rakamı karşılaştırın.

## Sınırlar

- Hesaplama süresi ölçülmez; app verisiz açıldığı için bulgular ifadenin yapısına dayanır.
- `$(=…)` içindeki hesabın sonucu bilinmez; o kısım yer tutucu sayılır.
- Ayrıştırılamayan ifadeler kurallardan geçmez; app'in üstünde sayısı ve listesi görünür.
- Eklentilerin (extension) kendi alanlarında tuttuğu ifadeler, alan adı tanınmıyorsa atlanabilir.
- Mashup'ta kullanılan ve kullanılmayan nesneler ayrılmaz.
- Gerçek bir Qlik sunucusunda henüz denenmedi: Engine, QRS ve metadata çağrıları belgelere göre yazıldı ve yerel sahte bir sunucuyla sınandı. İlk kurulumda `baglanti-test.js` bunun için var.

## Güncelleme

`dataDir`, sertifikalar ve `local.json` kod klasörünün dışında tutulursa (`CONFIG_FILE` ile) yeni sürüm yeni klasöre açılır; okunan ifadeler, bilinçli işaretleri ve kural ayarları korunur.

Tek dosyalık paket: `npm run bundle`.
