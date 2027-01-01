# qlik-ifade-denetim

Qlik Sense (on-prem) app'lerindeki ifadeleri **veri yüklemeden** okur, ayrıştırır ve 117 kuralla denetler.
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
                         # serhan / deneme (hepsi, yönetici), ekipa / deneme (Operasyon ve kendi taslağı, geliştirici)
                         # onay / deneme (yayımlanmış app'ler, onaylayan)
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
node baglanti-test.js prod "App adı" --kullanici "SIRKET\ali"   # bu kişinin Qlik'te gördüğü app'ler de
```

Her adımı (QRS, veri modeli, app'i verisiz açma, denetim) ayrı ayrı TAMAM ya da HATA diye yazar.

5. `npm start`

### Kural testi (isteğe bağlı)

`kural-testi.js`, kuralların dayandığı Qlik davranışlarını gerçek Engine'de sınar. Örnek veriyi (`test-veri.qvs`) yalnız bağlantı boyunca bellekte yaşayan geçici bir app'e yükler, `testler.json` içindeki ifadeleri çalıştırır ve sonucu `kural-testi-sonuc.txt` dosyasına yazar. Var olan app'leri açmaz. Test ortamında çalıştırın; varsayılan 5.000.000 satır sunucuya yük bindirir.

```bash
npm run build
node kural-testi.js test            # ortam id'si
node kural-testi.js test 0          # yalnız doğruluk testleri, hız testi yok
node kural-testi.js test 10000000 --yalniz P46-P50   # yalnız seçilen hız testleri
node kural-testi.js test 5000000 --test 2   # ikinci test: ilkinde ölçülmeyen kurallar (testler2.json, test-veri2.qvs)
```

### Qlik sürüm geçişi testi

`surum-testi.js` iki kural testini de çalıştırır, sonucu saklanan önceki koşuyla (`kural-referans.json`) karşılaştırır ve dayanağı değişen kuralları yazar. Rakamlar birebir, hızda yavaş ve hızlı yazım arasındaki fark karşılaştırılır.

```bash
npm run build
node surum-testi.js test            # geçişten önce ve sonra; 10.000.000 satır, sunucuya yük bindirir
node surum-testi.js test 0          # yalnız rakamlar, hız ölçülmez
node surum-testi.js --onayla        # son sonuçları yeni karşılaştırma tabanı yapar
```

`--onayla`, `kural-kanit.json` dosyasını da yeniler: yeni sürümün sonuçları **Kural rehberi** ekranında eskisinin yanında görünür. Çıkış kodu 0: aynı, 2: değişen var, 1: hata.

## Giriş ve yetki

Gerçek Qlik'e bağlı ortamda giriş zorunludur. Kullanıcı AD adı ve şifresiyle girer ve **Qlik'te kendi yetkisiyle gördüğü app'leri** görür; servis kullanıcısının gördükleri kimseye açılmaz. Giriş qlik-task-akis ile aynıdır: `local.json` içindeki `auth` bölümünü oradan kopyalayabilirsiniz (`yetkiFile` ve `secretFile` yolları bu uygulamanın dosyalarını göstermeli).

- `auth.mode`: `ldap` (Active Directory, varsayılan). `none` (giriş yok) ve `mock` (örnek kullanıcılar) yalnız örnek veriyle çalışır; ortamlardan biri gerçek Qlik'e bağlıysa yerlerine `ldap` kullanılır.
- Kullanıcı `kullanici`, `SIRKET\kullanici` ya da `kullanici@sirket.local` yazabilir. `yetki.json`'daki grup satırları için `baseDN` dolu olmalı.
- Giriş sorunlarında, derledikten sonra repo kökünde `node ldap-test.js <kullanici>` ağ, sertifika, giriş ve yetki eşleşmesini adım adım dener.

**Qlik'teki yetki:** Sunucu, kullanıcının kimliğiyle (`X-Qlik-User`) Engine'den app listesini ister (`GetDocList`). Girişte alınır, 5 dakikada bir yenilenir.

- Kimlik `ldap.domain` ile kullanıcı adından kurulur. Qlik'teki user directory adı `ldap.domain`'den farklıysa `auth.qlikDizini`'ne yazın.
- Qlik'e ulaşılamazsa son bilinen liste en çok 24 saat kullanılır; o da yoksa yalnız `yetki.json`'ın gösterdiği app'ler görünür. Qlik kullanıcıyı reddederse (kayıt ya da lisans yok) eski liste de kullanılmaz. Neden ekranda yazar.
- Taranmayan app, kullanıcı Qlik'te görse de listede yoktur.
- Section access app'in bulgularını gizlemez: app'i Qlik'te görebilen, ifadelerini de görür. Veri okunmaz, ama ifadenin içinde yazılı değerler görünür.
- **Kişisel ve topluluk sayfaları hiç okunmaz**, bunların yer imleri de. Yalnız app'in kendi (onaylı) sayfaları denetlenir, app'i gören herkes aynı sonucu görür. Yayımlanmamış app'te bütün sayfalar Qlik'e göre kişisel olduğu için orada hepsi denetlenir. Kullanılmayan alan (J2) ve gereğinden ayrıntılı alan (J1) bulgularında, app'te okunmayan sayfa varsa bu yazar.
- Bir kişinin listesini denemek için: `node baglanti-test.js prod "App adı" --kullanici "SIRKET\ali"`.

**`yetki.json`** (yeri `auth.yetkiFile`) bunun üstüne eklenir. Boş olabilir (`{}`). Dosya değişince yeniden başlatmadan okunur.

```json
{
  "gruplar": {
    "QS_Yonetici": { "ortamlar": ["*"], "yonetici": true },
    "QS_Ifade_Gelistirici": { "ortamlar": ["prod"], "gelistirici": true, "haricAppler": ["Personel Primleri"] },
    "QS_Ifade_Onay": { "ortamlar": ["prod"], "streamler": ["Operasyon", "Tahsilat"], "onaylayan": true }
  },
  "kullanicilar": {
    "ali.veli": { "ortamlar": ["prod", "test"], "appler": ["1c0a7f52-0001-4d3e-9a10-000000000001"] }
  }
}
```

- `gruplar` AD grubu, `kullanicilar` tek kullanıcı içindir. `ortamlar` her satırda yazılmalıdır, `"*"` hepsi demektir. App'ler id ya da adla yazılır.
- **Ekler:** `streamler` ve `appler`, kullanıcı Qlik'te görmese de gösterir. `"streamler": ["*"]` taranan bütün yayımlanmış app'leri açar; yalnız bilerek yazın.
- **Çıkarır:** `haricStreamler` ve `haricAppler`, kullanıcı Qlik'te görse de gizler. Aynı satırda `appler`'e yazılan app, stream'i hariç olsa da görünür; `haricAppler` o satırda hepsinden üstündür. Başka bir satırın açıkça eklediği app görünür.
- Satırlar karışmaz: bir satırın ortamı öbürünün stream'iyle birleşmez.
- **Roller:** `gelistirici` bulguyu bilinçli işaretler, `onaylayan` bu işaretleri onaylar ya da reddeder, `yonetici` kural ayarlarını değiştirir ve iki rolü de taşır. Stream ve app yazmayan satırın rolü, kullanıcının Qlik'te gördüğü bütün app'lerde geçer; yazan satırınki yalnız o satırın gösterdiklerinde. Rolü olmayan yalnız bakar. Kimse kendi işaretini onaylayamaz.
- **Yayımlanmamış app**'i Qlik'te görebilen (sahibi gibi) burada da görür. Stream'e göre eklenen yetki (`"*"` dahil) ve app adı onu göstermez; app'in **id'si** gösterir, çünkü başkasının kopyası yayındaki app'le aynı adı taşıyabilir. `yonetici` satırında `"streamler": ["*"]` da varsa hepsi görünür. `tarama.yayimlanmamis` açılırsa taranan yayımlanmamış app'leri `"*"` satırları da görür.
- Dosya yoksa ya da bozuksa hariç tutulanlar bilinemeyeceği için kimse app göremez, nedeni sunucu günlüğüne yazılır.
- Kontrol sunucudadır: görülemeyen app'in adı, bulguları ve tarama durumu tarayıcıya hiç gönderilmez.

## Toplu tarama ve önbellek

- Sunucu app listesini QRS'ten `tarama.dakika` aralığıyla (varsayılan 5) okur. İlk okumadan sonra yalnız değişen kayıtlar istenir; 6 saatte bir bütün liste baştan okunur.
- **Yalnız değişen app açılır.** Sayfa, ana öğe ya da değişkenleri değişen app baştan okunur. Yalnız yüklemesi değişen app'in değişkenleri ve modeli yenilenir. Değişmeyen app'e gidilmez.
- **Değişiklik yalnız QRS'teki değişiklik zamanından anlaşılır** (`modifiedDate`); başka sürüm bilgisi okunmaz. App kaydına ek olarak sayfa, ana öğe ve değişken kayıtlarının zamanına da bakılır (`app/object`). Bu liste tek istekte okunamazsa türlere bölünür. Hiç okunamazsa app kaydının zamanı kullanılır; tarama çalışır ama app, ifadeleri değişmese de kaydı her değiştiğinde yeniden açılabilir. Bu durum üst satırda soluk yazıyla belirtilir, nedeni üzerine gelince görünür. Liste saatte bir yeniden denenir.
- Sonuçlar `<dataDir>/<ortam>/app/<id>.json` dosyalarında kalır; uygulama yeniden başlayınca app'ler tekrar okunmaz.
- **Bulgular da diskte saklanır** (`<dataDir>/<ortam>/sonuc/<id>.json`); app seçilince yeniden hesaplanmaz, dosyadan gelir. App yeniden okununca, kural ayarı ya da kural kodu değişince (yeni sürüm) kendiliğinden yenilenir. `sonuc` klasörü silinebilir, yeniden oluşur. Yeni sürümün ilk açılışında bütün app'ler arka planda bir kez denetlenir; üst satırda kaç app kaldığı yazar, o sırada açılan app öne alınır.
- Denetim ayrı iş parçacığında çalışır (en çok 2; biri ekranda bekleyen kullanıcıya ayrılır). Tarama sürerken ekran beklemez.
- **Ekranlar Qlik'e gitmez**, sunucudaki son okumayı gösterir (kullanıcının app listesi 5 dakikada bir sorulur; eldeki liste 15 dakikadan yeniyse ya da Qlik yanıt vermiyorsa ekran bu soruyu beklemez, eldekini kullanır). App okutan iki düğme vardır: **Yeniden oku** ve **Şimdi denetle** tek app'i sıranın önüne alıp hemen, verisiz açar. Aynı app için üst üste istek bir kez okutur, app listesi bu yüzden 15 saniyede birden sık istenmez.
- **Yayımlanmamış app** taranmaz; Qlik'te görebilen kişi sol paneldeki **Yayımlanmamış app denetle** ile ister. Kendiliğinden yenilenmez, değişince ekranda yazar. 7 gün yeniden okunmazsa listeden düşer. Bulguları bilinçli işaretlenmez; app yayımlanınca taramaya girer.
- App bütün okumalarda `OpenDoc` çağrısının `qNoData` parametresiyle, veri belleğe alınmadan açılır. Okunamayan app 60 dakikada bir ya da değişince yeniden denenir.

| Ayar (`tarama`) | Ne yapar |
|---|---|
| `dakika` | Okuma aralığı. 0: yalnız açılışta |
| `paralel` | Aynı anda açılan app sayısı (varsayılan 2) |
| `streamler` / `haricStreamler` | Yalnız bu stream'ler / bunlar dışındakiler. Örnek: QVD üreten app'lerin stream'ini hariç tutun |
| `yayimlanmamis` | Yayımlanmamış app'ler de okunsun mu (varsayılan hayır) |
| `appler` | Stream'ine bakılmadan okunacak app id ya da adları. Tek app ile başlamak için `streamler`'e olmayan bir ad, buraya app'i yazın |

## Veri modeli

Tablo, alan ve satır sayıları app açılmadan `/v1/apps/<id>/data/metadata` adresinden okunur. Bu yol çalışmazsa D1'in tablolar arası kontrolü, B6, C9, D7-D9, D11, D15, E1, E9, E13, J1-J10, K3 ve H1'in alan kontrolü çalışmaz; ekranda app'in üstünde yazar.
`qlik.modelOkuma`: `metadata` (varsayılan), `veriyle` (metadata okunamazsa app **veriyle** açılır; sunucuya yük bindirir), `kapali`.

## Ekran

- **App listesi:** arama kutusu app, stream, sahip ve son değiştirende arar; birden çok kelime yazılırsa hepsi geçmelidir. Stream, app, sahip ve son değiştiren Süzgeçler düğmesinden seçilir: aynı alanda seçilenlerden herhangi birine, farklı alanların hepsine uyanlar listelenir. Liste ve app'lerin altındaki sayılar bulgu süzgeçlerine de uyar (1.16): önem, öncelik, hata türü, nesne tipi gibi bir seçimde uyan bulgusu kalmayan app listeden düşer, açık app "süzgece uymuyor" yazısıyla kalır. App açıkken ortadaki arama kutusu yalnız o app'te arar, listeyi değiştirmez.
- **Tüm app'ler:** üç görünüm vardır: App'ler, Nesneler (düzeltmeye nereden başlanacağı) ve Hata türleri (kaç app'te, kaç nesnede). Sütun başlığına tıklanınca sıralanır. Süzgeç, açılan app'in içinde de geçerli kalır.
- **Kategoriler:** Kritik, Uyarı, Bilgi, **Ayrıştırılamadı** ve **Dinamik ifade**. Ayrıştırılamadı, uygulamanın çözemediği için hiçbir kuraldan geçmeyen ifadelerdir. Dinamik ifade, metni çalışma anında üretildiği için elle bakılması gerekenlerdir; hata sayısına girmez. Qlik'in kendisi sözdizimi hatası bildirdiyse H1 (Kritik) yazılır.
- **Son değiştiren:** app'in sayfa, ana öğe ve değişkenlerinde en son değişikliği yapan kişi (QRS `modifiedByUserName`). `INTERNAL` servis hesapları kişi sayılmaz.
- **Nesneler ve İfadeler:** nesne ve ifade başına toplam hata sayısı yazar; kritiğe, toplama ya da ada göre sıralanır. Nesneler sayfalara göre gruplanır, istenirse tek listede sıralanır. Sayfa adının yanında id'si ve **Sayfayı aç** bağlantısı vardır.
- **Ayrıntı (sağ panel):** nesnenin türü ve id'si, ifadenin nesnede yazıldığı bölüm (ör. "Ölçü 2: Tahsilat › Sıralama") ve **Nesneyi aç**: nesne Qlik'te tek başına açılır (`/single/?appid=…&obj=…`). **Bu ifadedeki bütün bulgular** özeti ve sayıyı gösterir; açılınca liste gelir, tıklanan bulgu orta panelde açılır. Bağlantılar `qlik.hubUrl` boşsa görünmez; sanal proxy varsa adrese önekini ekleyin.
- **Kurallar:** kural başına bulgular, etki ve aksiyon.
- **Sayfada olmayanlar** (Nesneler sekmesinin altında): ana ölçüler, ana boyutlar, ana görselleştirmeler, değişkenler ve yer imleri. Bulgusu olmayanlar da listelenir; tanımı ve kullanıldığı yerler yazar. Kullanılan bir öğeden doğan bulgu, sayıya kullanıldığı nesnede bir kez girer; öğenin satırında yalnız gösterilir. "Kullanılmıyor", bu app'in nesneleri için geçerlidir; script, mashup ve uzantılar aranmaz.
- **Yer imleri:** hangi alanlarda kaç değer seçili olduğu okunur, seçili değerlerin kendisi okunup saklanmaz (veri içerir). Modelde olmayan alan H1 bulgusu olur. Yer imi değişikliği tek başına app'i yeniden okutmaz; app'in sonraki okumasında yenilenir. Kişisel ve topluluk yer imleri okunmaz.
- **Modele taşınacaklar:** script'te yapılacak iş, taslak satırı ve bu işle sadeleşecek nesne sayısı. En çok nesneyi etkileyen önce gelir.
- **Alanlar:** veri modelindeki alanların ve tabloların bulguları (J1-J10), bellekte en çok yer kaplayan önce. Alanın tablosu, farklı değer sayısı ve bellekteki boyutu yazar.
- **Bilinçli işaretleme:** geliştirici nedenini yazıp onaya gönderir. Onaylanana kadar hata sayılır. Onaylanınca hata sayılarından düşer; kendi kategorisinde "onaylı bilinçli" etiketiyle ve ayrıca **Bilinçliler** sekmesinde görünür. Reddedilirse hata olarak kalır. İşaret istenirse app'teki bütün aynı parçalara uygulanır; 1.4 öncesi işaretler onay bekliyor sayılır.
- **İşaretli ifade değişince** işaret yeniden onaya düşer, bulgu onaylanana kadar hata sayılır ve onaylayan eski ile yeni hali birlikte görür. Bakılanlar: ifadenin tamamı ve ona giren bütün değişkenlerin tanımı (iç içe olanlar dahil); ifadesi olmayan bulguda nesnenin boyutları ve ölçü sayısı, alanda tabloları ve türü. Yalnız boşluk ya da açıklama farkı düşürmez. App geneli işaretten sonra aynı parçayla eklenen yeni ifade de onaya düşer. İfade eski haline dönerse onay geri gelir. **Düşürmeyenler:** verinin büyümesi ve ifade aynı kalırken yalnız veri modelinin değişmesi. 1.10 öncesi işaretlerde metin saklı değildi; yeni sürümün ilk okuduğu hali başlangıç sayılır.
- **İfade dene:** app'in başlığındaki düğme. Yapıştırılan ifade, app'in değişkenleri, veri modeli ve öteki ifadeleriyle denetlenir; grafiğin boyutları yazılırsa ölçü ile boyutun ilişkisine bakan kurallar da çalışır. Qlik'e gidilmez, ifade hesaplanmaz ve saklanmaz. Qlik'in kendi sözdizimi kontrolü burada çalışmaz.
- **Kural rehberi:** her kuralın açıklaması, örneği, etkisi, aksiyonu ve gerçek Qlik'te ölçülen sonucu (hatalı ve önerilen yazımın rakamı, kaç kat hızlı olduğu, Engine sürümü). Bulgunun ayrıntısındaki **Kural bilgisi ve test sonucu** bağlantısıyla da açılır. Ölçülmeyen kuralda bu yazar. Sonuçlar kök klasördeki `kural-kanit.json` dosyasından okunur; dosya değişince yeniden başlatmak gerekmez. Hız, Doğruluk ve Bakım düğmeleriyle süzülür. Kurallar önem, etki, fayda, kolaylık ve önceliğe göre süzülür (1.18); birkaç başlık birlikte seçilebilir, kural ayarlarında değiştirilen değer geçerlidir. Önemi ifadeye göre değişen kural (örneğin Aggr varsa Kritik) kuralın kendi önemiyle süzülür.
- **Süzgeçler penceresi** (1.15): bütün süzgeçler buradadır; panellerde yalnız arama kutusu ve sıralama kalır. Seçimler çubuğunun başındaki Süzgeçler düğmesiyle açılıp kapanır. Alanlar boşluksuz döşenmiş liste kutularıdır; başlığına tıklanan kutu daralır, "Hepsini daralt" ve "Hepsini aç" görünen bütün alanlara uygulanır, daralan alanın seçimi başlığında yazar, bu düzen tarayıcıda kalır (1.16); ⓘ sınıflandırmanın anlamını açar, 10'dan çok değeri olan kutuda arama vardır. Pencere başlığından taşınır, kenarlarından ve köşelerinden boyutlandırılır, yeri ve boyutu tarayıcıda kalır. Arkadaki ekranı kilitlemez, seçim yapıldıkça sonuçlar değişir.
- **Renkler** (1.16): kırmızı Kritik, sarı Uyarı, mavi Bilgi, mor Ayrıştırılamadı, turkuaz Dinamik ifade; rozet, satır, başlık ve sayı kutusunda aynı anlama gelir. Nesne satırı içindeki en ağır öneme göre boyanır. Yeşil öneri ve aksiyondur. Seçili bulgunun ifadedeki yeri açık sarıdır. Renkler `web/src/styles.css` içindeki değişkenlerdedir. Her önemin renginin yanında kendi ikonu da vardır. İkonlar `web/src/components/Ikon.tsx` içindeki çizimlerdir (Lucide, ISC lisansı), internetten bir şey yüklenmez; sekmelerdeki ikonlar dar panelde gizlenir.
- **Değerlerin renkleri** Qlik Sense'teki gibidir ve alanın kendisi dışındaki bütün süzgeçlere göre hesaplanır: seçili yeşil, mümkün beyaz, alternatif (bu alanda başka değer seçili) açık gri, dışlanmış koyu gri. Yanındaki sayı seçilince görülecek bulgudur (nesne tipinde nesne, app alanlarında app). Sıra seçili, mümkün, alternatif, dışlanmış; imleç listedeyken sıra değişmez. Dışlanmış değere tıklanınca değer seçilir, onunla çelişen öbür süzgeçler kalkar. App açıkken app alanları yalnız sol listeyi daraltır. Yapay veriyle (1.000 app, 200 bin bulgu) her seçimde listelerin hesaplaması yaklaşık 15 ms, tablonunki en çok 75 ms sürdü; ilk açılışta bir kez 130 ms.
- **Seçimler çubuğu** (1.15): üst çubuğun altında hep durur; başında Süzgeçler düğmesi, yanında uygulanmış seçimler ve aramalar vardır. Tek değer seçiliyse kendisi, birden çoksa `3 / 45` gibi seçilen ve toplam sayısı yazar. Kutucuğa tıklanınca alanın listesi açılır, çarpı kaldırır, "Tümünü temizle" hepsini siler (sol listenin sıralaması kalır). Tam ekran panelde de üstte kalır. Süzgeçler düğmesinin yanındaki geri ve ileri düğmeleri son 100 seçim adımını geri ve ileri alır (1.16); "Tümünü temizle" de geri alınır, sıralama adım sayılmaz.
- **Kural ayarları:** kuralı kapatma, önemini, faydasını ve kolaylığını değiştirme, sınırlar (kolon sayısı, satır sayısı, If kademesi gibi). Kaydedince app'ler Qlik'e gidilmeden yeniden denetlenir.

![Modele taşınacaklar](docs/02-model.png)
![Kurallar](docs/03-kurallar.png)
![Sayfada olmayanlar](docs/04-sayfada-olmayanlar.png)
![Alanlar](docs/05-alanlar.png)
![Bütün app'lerde hata türleri](docs/06-hata-turleri.png)
![İfade başına hatalar](docs/07-ifadeler.png)
![Bilinçliler ve onay](docs/08-bilincliler.png)
![Hata vermeden yanlış rakam üreten ifadeler](docs/09-gizli-hatalar.png)
![Kural rehberi](docs/10-kural-rehberi.png)

## İfadelerde arama (1.19)

Üst çubuktaki **İfadelerde ara** düğmesi, kullanıcının gördüğü bütün app'lerin ifadelerinde arama ekranını açar. Arama yazıda değil ayrıştırılmış ifadededir: "Match kaç yerde 4 parametreyle kullanılmış", "hangi set koşulları dinamik", "Sum içinde If geçen ama Aggr geçmeyen ifadeler" gibi sorulara yanıt verir.

![İfadelerde arama](docs/17-ifadelerde-arama.png)

- **Satırlar:** *Fonksiyon kullanımları* görünümünde her satır bir fonksiyonun tek kullanımıdır (`Sum(If(Match(...)))` üç satırdır). *Set koşulları* görünümünde her satır set analysis içindeki tek koşuldur (`Yil={2025}`). İki görünüm aynı seçimleri paylaşır.
- **Süzgeçler:** fonksiyon, parametre, içerik, set analysis, set koşulu, aynı ifadede, yer ve app alanları, Süzgeçler penceresindeki gibi boşluksuz döşenmiş kutularda. Değerlerin yanında kaç kez geçtikleri yazar; her seçim öteki alanların değerlerini ve sayılarını günceller. 200'den çok değeri olan listede en sık geçenler görünür, kalanı arama kutusuyla bulunur. Alan tanımları: `server/src/ifade/arama-alanlari.ts`.
- **Aynı ifadede:** *Aynı ifadede geçsin* (seçilenlerin hepsi) ve *Aynı ifadede geçmesin* ifadenin bütününe bakar, fonksiyonların iç içe olması gerekmez.
- **Birden çok set koşulu seçimi** aynı koşulda aranır: alan `Yil`, tür `Dinamik` seçilince Yil koşulu dinamik olan fonksiyonlar gelir.

Neyin nasıl sayıldığı:

- Yorumlar hiçbir aramada çıkmaz.
- Değişkenin ve ana öğenin içindeki fonksiyonlar tanımında bir kez sayılır, yanında kaç ifadede ve nesnede kullanıldığı yazar. Adı çalışırken oluşan çağrılar (`$(vOlcu_$(vSecim))`) bu sayıya girmez. Değişkenden gelen set koşulu, fonksiyon ararken kullanıldığı fonksiyonda da bulunur. Tanımı tek başına okunamayan değişkenin içi kullanıldığı yerde sayılır.
- `$(=…)` ile seçilen metinler (`$(=If(x,'Sum(A)','Sum(B)'))`) ayrıştırılır, *Yazıldığı yer* alanında "Metin içinden" görünür. `$()` dışındaki tırnaklı metin ifade sayılmaz, Qlik de çalıştırmaz.
- Metni çalışırken üretilen ve ayrıştırılamayan ifadeler ekranın üstünde sayılır; sayılar onlar için eksiktir.
- Fonksiyonu olmayan ifadeler ve düz alan boyutları "(fonksiyon yok)" satırıdır; alan ve değişken aramasında bulunurlar.
- "Bulgusu var" süzgeci bilinçli işaretlenen bulguları da bulgu sayar.

Dizin denetimle birlikte diske yazılır (`kullanim/<app>.json`), ilk aramada belleğe alınır ve 30 dakika aranmayınca bırakılır. Üretilmiş 300 app, 52 bin ifade ve 315 bin kullanımda ilk açılış yaklaşık 3 sn, sonraki aramalar 0,1-0,4 sn, açık süzgeç kutularının tamamı 0,7 sn sürdü; bellek yaklaşık 400 MB. Süre kullanım sayısıyla orantılı artar. 1.19'a geçince bütün app'ler diskteki kayıttan bir kez yeniden denetlenir, Qlik'e gidilmez.

## Yapı sorgusu (1.20)

Arama ekranındaki **Yapı sorgusu**, iç içe kuruluşları Qlik ifadesi gibi yazılan bir kalıpla bulur: "set içinde `$(=…)`, onun set'inde yine `$(=…)`", "Aggr içinde Aggr", "en az üç kat iç içe If". Süzgeçlerle ve yazı aramasıyla birlikte çalışır, seçimler çubuğunda görünür, geri alınabilir.

![Yapı sorgusu](docs/18-yapi-sorgusu.png)

Aynı sorgu üç yoldan kurulur:

- **Yazarak:** fonksiyon, alan, değişken, tür ve yer adları sıklıklarıyla önerilir (Tab ya da ok tuşları), hatanın yeri gösterilir. *Örnekler* hazır sorguları, *Nasıl yazılır* bütün işleçleri açar.
- **Kutularla:** her kutu, sorgunun o yerinde gerçekten bulunan seçenekleri kaç kez geçtikleriyle listeler.
- **Örnekten:** sonuçta bir fonksiyona tıklanınca o parça seçilir, yeniden tıklanınca onu saran fonksiyon. *Benzerini bul* parçanın kuruluşunu sorguya çevirir: alanlar "ne olursa olsun", sabitler türüyle aranır; kutusundan örnekteki haline döndürülebilir.

| Yazım | Anlamı |
| --- | --- |
| `*` · `...` | herhangi bir değer · kalan parametreler. `Max(*, *)` tam iki parametrelidir |
| `>> If(...)` · `>>{2,}` · `>>{1,3}` | burada ya da içinde herhangi bir derinlikte · en az iki, bir ile üç fonksiyon düzeyi içeride |
| `(Sum\|Avg)(...)` · `[Range*](...)` · `*(...)` · `#toplam(...)` | fonksiyon seçenekleri, yıldızlı ad, herhangi biri, türüne göre |
| `Match(...){parametre>4}` · `If(...){kat>=3}` | parametre sayısı · aynı fonksiyonun iç içe kaç kat olduğu |
| `!If(...)` · `(A \| B)` | bu değil · biri ya da öteki |
| `#sayı` `#metin` `#alan` `#değişken` `#dse` `#koşul` `#işlem` · `#sayı{>5}` | değerin türü · sabitin aralığı |
| `?x:Sum(...)` … `?x` | iki yerde aynı parça: `If(?x:Sum(...) ~ *, ?x, ...)`; `~` herhangi bir karşılaştırma |
| `$(=Max(...))` · `$(vKur*)` | açılımın içi · değişken adı |
| `{<Yil=...>}` · `{<Yil=#kaldır>}` · `{<Yil={#arama}>}` · `{1<...>}` · `!{...}` · `{>> Max(...)}` | set koşulu, seçimi kaldıran, araması olan, bütün veride, set yok, set'in içinde herhangi bir yerde |
| `VE` `VEYA` `DEĞİL` · `yer:Ölçü app:Satış* kural:B3` | aynı ifade için birleştirme, büyük harfle · yerine göre |

Kurallar: yazılmayan set, `distinct` ve `total` fark etmez. Set'te yazılan koşullar aranır, başkaları da olabilir. Parametre sayısı `...` yoksa tamdır. Büyük küçük harf fark etmez. `*` değer yerinde joker, iki değer arasında çarpmadır. `>>` önde "içinde" demektir; Qlik'in aynı yazımlı bit kaydırma işleci aranamaz.

Sayılan, kalıbın bulunduğu fonksiyondur. Bütünüyle bir değişkenden gelen parça değişkenin tanımında bir kez sayılır. Ayrıştırılamayan ifadede yalnız okunabilen kısma bakılır; `DEĞİL` bu ifadelerde yanılabilir.

Sunucu önce gereken fonksiyonlar geçmeyen ifadeleri eler, kalanı yeniden ayrıştırıp karşılaştırır ve son 8 sorgunun sonucunu saklar. 1,5 saniyede bitmeyen sorguda bulunanlar hemen gösterilir, kalan app'ler arkadan eklenir. Üretilmiş veride ölçülen, sorgu ilk kez sorulduğunda: 300 app ve 63 bin ifadede 1-2 sn (en geniş sorgu 3,5 sn), 800 app ve 167 bin ifadede 2-3,5 sn (en geniş 8 sn); bellek 410 ve 710 MB. Kod: `server/src/ifade/kalip.ts` (yazım), `kalip-esle.ts` (karşılaştırma), `yapi.ts`.

## Kuralların çalışma biçimi

İfade önce ağaca çevrilir, kurallar ağaca bakar; metin araması yapılmaz. `$(vDegisken)` içeriği açılır, ekranda hem açılmış hem yazıldığı hali görünür. İfade uzunluğu kuralı yoktur.

Kural listesinde net olmayan yerlerde yapılan seçimler:

- **Açıklamalar** (`//` ve `/* */`) atılır: içlerindeki hesaplama, alan ve değişken bulgu üretmez, tekrar aramasında fark sayılmaz. Ekranda yazıldığı hali görünür.
- **`$(…)` açılımları** dört türe ayrılır:
  - *Sabit değişken* (`{<$(vFiltre)>}`): tanımı yerine konur.
  - *Değer hesaplayan* (`Yil={$(=Max(Yil))}`): yerine tek bir değer varmış gibi dış ifade denetlenir, içteki hesaplama ayrıca denetlenir.
  - *Metin seçen* (`$(=If(vSecim=1,'Sum(A)','Sum(B)'))`, `Pick`, `$(vOlcu_$(vSecim))`): her olası metin ayrı ifade gibi denetlenir. Bir ifadede en çok 20 olası yazım denetlenir; fazlası varsa Dinamik ifade bulgusu toplam sayıyı yazar.
  - *Metin üreten* (`$(='Sum(' & vAlan & ')')`, formülü metin alanından okuyan `$(=Only(Formul))`): **Dinamik ifade** olur. İfadenin kalanı ayrıştırılabiliyorsa yine denetlenir.
- **Değişken katmanları:** ayrıntı panelinde ifade yazıldığı gibi, katman katman ya da tamamı açılmış görülür; `$(=…)` içindeki değişkenler de açılır, tanımı `=` ile başlayan değişken `$(=tanım)` olarak yazılır. `$()` olmadan yazılan değişken adı (`vDonem='YTD'`) açılmaz, Qlik onu değer olarak okur. Boyutlar da böyledir (1.16): `=` ile başlamayan `$(vBoyut)` ve `[$(vAlan)]` de açılır; hesaplama çıkarsa kurallardan geçer, alan adı çıkarsa modelde olup olmadığına bakılır. Nesnenin boyutlarındaki, ana ölçü, ana boyut ve değişken tanımlarındaki değişkenler de katman katman görülür.
- **Renkler:** fonksiyon, alan, değişken ve metin Qlik’in ifade ekranındaki gibi ayrı renktedir; Qlik renk kodlarını yayımlamadığı için tonlar yaklaşıktır.
- **Set işlemleri:** `Alan=-{'x'}` (x dışındaki bütün değerler), `{'a'}-{'b'}`, `P()+{…}`, `{-($+BM01)}` gibi yazımlar Qlik'in söz dizimine göre okunur. `=-{…}` kullanıcının o alandaki seçimini yok sayar, `-=` seçimin içinden çıkarır; aynı sayılmaz.
- **Aynı set mi:** tekrar arayan bütün kurallar (A10, C3, C12, D6, E12, G1-G4, I3) koşul ve değer sırasını, tırnak ve `$` farkını, `+` ve `*` ile birleşen setlerin sırasını yok sayar.
- **A14** (3 ve daha derin If): çözüm koşulun neye baktığına göre yazılır. Satırdan bağımsızsa (değişken, seçim fonksiyonu) kod döndüren tek değişken ve hesaplama başına değişken, hazır taslağıyla; satırdaki değerse KPI tablosu; kod çevirmeyse script kolonu; bir hesaplamanın eşiğiyse If kalabilir. Koşuldaki alan nesnenin boyutu değilse değerinin seçimden mi satırdan mı geldiği anlaşılamaz, bulgu bunu söyler. Bu If için A4, A6 ve A7 ayrıca yazılmaz. Toplamın içindeki If'ler derin de olsa A1-A3'te kalır.
- **H3** (eşittirli değişken): ölçünün tamamı değişkense Kritik, bir parçasıysa Uyarı.
- **D7:** bir nesnede aynı ölçü tablosu ve aynı boyut için tek bulgu yazılır.
- **D8:** yalnız `Sum` ve distinct olmayan `Count` için; Min, Max, Avg'da yazılmaz.
- **F1:** yalnız tablo ve çubuk grafikte. **F2:** `Before` ve `After` da dahil.
- **G1, G2** (aynı hesaplama birçok nesnede): hepsi birebir aynı yazılmışsa Bilgi (G2), biri bile farklı yazılmışsa Uyarı (G1). Set içinde koşul ve değer sırası, tırnak ve `$` farkı da aynı hesaplama sayılır. Düz `Sum(Alan)` için G2 yazılmaz, G1 Bilgi olur.
- **Modele mi, master measure'a mı:** tek kayıttan hesaplanan parça (bayrak, satır çarpımı, metin işleme) modele, seçimle değişen toplam master measure'a gider. Bulgu her ifade için hangisinin geçerli olduğunu yazar. Aynı hesaplamanın master measure'ı zaten varsa adı yazılır. Ana ölçüden ya da bütünüyle tek değişkenden gelen ifadeler tekrar sayılmaz.
- **A8:** yalnız seçici bir alan ise.
- **I1:** kolon sayısı ya da boyutundaki farklı değer sayısı (100.000) sınırı aşan tablo.
- **J1** (gerektiğinden ayrıntılı alan): alanın geçtiği her yer aynı `Floor`, `Round`, `SubField` gibi çevirmeden geçiyorsa ya da yalnız güne bakan fonksiyonlarla kullanılıyorsa. `Round(Sum(X))` ve sayı biçimi kanıt sayılmaz. Set analysis, yer imi, liste kutusu ya da boyutta alanın kendisi kullanılıyorsa çıkmaz.
- **J2** (kullanılmayan alan): silme listesi değil, aday listesidir. Section access, mashup filtreleri, NPrinting ve başka app'ler görülmez. Adı `$(=…)` ile çalışma anında kurulan alanlar da listeye düşebilir. Tabloları bağlayan anahtarlar listeye girmez.
- **J3** (AutoNumber): yalnız metin anahtarlar; değeri ekranda gösterilen ya da set analysis'te kullanılan anahtar için yazılmaz.
- **J4:** `byte_size` farklı değer sayısına bölünür, 8 bayttan fazlaysa yazılır. Bu bilginin farklı değer başına boyutu verdiği gerçek sunucuda doğrulanmalı. **J5:** satır sayısı 0 olarak okunan tablo.
- **B6:** sıralama alanının farklı değeri değer alanınınkinden çoksa (tekrar kesin). Sayılar bunu göstermiyorsa yazılmaz.
- **C9:** Aggr boyutlarının farklı değer çarpımı grafiğin boyutundakinden azsa (boş satır kesin). `NODISTINCT` ve dışı `TOTAL` olanlar hariç.
- **C11:** Aggr boyutları grafiğin boyutlarıyla aynıysa yazılmaz.
- **D9:** iki ve daha çok tabloda bulunan alan. **D11:** aynı alan Aggr boyutuysa ve en az 10.000 farklı değeri varsa; varsayılan olarak **kapalı**, çünkü 10 milyon satırlık testte anahtarla kopyası arasında fark çıkmadı (2,33 ve 2,46 saniye); C4 ya da C5 Aggr'ı zaten kaldırıyorsa yazılmaz.
- **D10:** yalnız `Avg` içinde alanların bölümü ya da adı oran, yüzde, marj ile biten alan. `Sum(A/B)` bulgu değildir.
- **A11:** en çok 2 farklı değeri olan sayısal alan. Değerler okunmadığı için adı bayrağa benzemiyorsa (`BuYilMi`, `AcikFlag` gibi) Bilgi olarak yazılır; yön ve işaret alanları hariç.
- **E10:** yalnız modelde tarih etiketi olan alan (etiket gelmezse adı tarih olan) ve `>=` gibi arama olmayan değer. **E11:** adı ay olan, yılı içermeyen alan.
- **F3:** yalnız zaman boyutunda; `RowNo()` ile baştan toplama hariç.
- **I3:** renk ifadesi nesnenin bir ölçüsünün tamamını içeriyorsa. `Column(n)` renk ifadesinde gerçek Qlik'te denendi, çalışıyor.
- **D1 ve D8, tek değerli bağımsız alan** (kur gibi): öneri `$(=Replace(Only(Kur),',','.'))`. Yalnız `$(=Only(Kur))` yazılırsa ondalık virgüllü yerel ayarda ifade bozulur.
- **H2** başlık, renk ve koşullarda da bakılır; başlıkta Bilgi, çünkü çoğu zaman tek seçimi göstermek için bilerek yazılır.
- **D1:** ölçünün dışındaki bütün tablolar 100.000 satırdan küçükse Uyarı. Kayıt çoğalabiliyorsa (anahtar iki yanda da tekrar ediyorsa) ya da tablolar bağlı değilse Kritik kalır.
- **A1:** koşulda `<>` varsa "set boş kayıtları atar, rakam değişebilir" notu eklenir. **E7:** `-=` için önerilen bayrak boş kaydı da dışarıda bırakır; set de öyle yapar.

- **E1:** farklı değer sayısına bakılmaz; diğer alanda seçim yoksa sonuç 0 olduğu için Kritik. **C12:** set yalnız dıştaysa Uyarı, yalnız içteyse Bilgi. **I2:** Bilgi, Aggr varsa Kritik.
- **B3:** toplam içindeyse, ya da boyutta 1.000.000 ve daha çok satırlı bir tablonun alanındaysa Kritik (sınır ayarlanabilir).
- **C5:** anahtarda boş değer olduğu biliniyorsa önerinin paydasına `If(NullCount(K)>0,1,0)` eklenir; bilinmiyorsa bulgu bunu yazar. `NullCount`'un set'li hâli gerçek Qlik'te denenmedi.
- **C6:** `Max(Aggr(NODISTINCT …))` gibi sarmalı da yakalar; `Sum` sarmalında hazır öneri yazılmaz, çünkü değeri kayıt sayısı kadar toplar.

**Hata vermeden yanlış rakam üreten ifadeler (1.5):**

- **Boş değer bilgisi** (A1, D15, E16, I6, J10): `/data/metadata` içindeki `total_count` tablonun satır sayısıyla karşılaştırılır. Qlik belgesi bu sayının boşları hariç tuttuğunu açıkça yazmıyor. App'te hiçbir alanda sayı satır sayısından az değilse bilgi yok sayılır: D15 ve J10 susar, E16 Bilgi olur. `baglanti-test.js` kaç alanda az olduğunu yazar.
- **C13:** yalnız `Rank` bir sayı ya da değişkenle karşılaştırılıyor ve ikinci parametresi yazılmamışsa.
- **D14:** sıralama alanı tablosunda tekilse yazılmaz.
- **E13** (önceki dönem): boşaltılması gereken alanlar, dönem alanıyla aynı tablodaki zaman alanlarıdır. Tablo takvim değilse (adı takvim değil, zaman alanları da alanların yarısını geçmiyor) yalnız adı sade dönem olanlar (`YilAy` gibi) sayılır; `VadeTarihi` sayılmaz. `Yil` için yalnız yılı da söyleyen alanlar istenir: Ay seçimi önceki yılda da geçerlidir. `*=` boşaltma sayılmaz. Yalnız ay alanı E11'dir.
- **E15:** ifadede ya da nesnenin koşulunda `GetSelectedCount`, `GetPossibleCount` ya da `Count(distinct …)` ile tek değer denetleniyorsa ve alan "her zaman tek seçili" ise yazılmaz.
- **H8:** eksi işareti dışarıda çevriliyorsa (`-Sum(…)`, `fabs`, `*-1`) ya da iki karşılaştırma çarpılıyorsa yazılmaz.
- **H9, H10, H11** değişken açılmadan önceki yazıma bakar. H10 `Match` içinde ve sette yazılmaz: `1,5` orada iki değerlik liste olabilir. `$(#vOran)` önerilmez, testte ondalık virgülü düzeltmedi.
- **I5:** biçimdeki tırnaklı ya da ters bölülü `%` yalnız yazı sayılır.
- **I7** yazılan nesnede I1 yazılmaz.
- **I8** (hesaplama koşulu yok, 1.14): I1 ve I7 yazılmayan, veri hesaplayan her nesnede; grafik, tablo ve KPI. Ağır hesaplama varsa (Aggr, Kritik hız bulgusu ya da toplam içinde metin birleştirme) I1, I7 ve I8 Kritik olur. Hangi alanların zorunlu olduğu bilinmediği için öneride alan adı yazılmaz, var olan koşulun eksik olup olmadığına bakılmaz. Sayfanın ya da kapsayıcının gösterme koşulu hesaplama koşulu sayılmaz.
- **J6:** anahtar iki tabloda da tekrar ediyor **ve** bir grafiğin boyutu oradan geliyorsa.
- **J8:** Qlik en küçük ve en büyük tarihi vermiyor. Adı tarih olan, saat söylemeyen ama etiketi saat taşıdığını gösteren alana bakılır.
- **J9:** yalnız adı kod ile biten sayısal alan; değer okunmadığı için "kontrol edin" der. Yalnız baştaki sıfırlar için geçerlidir.
- **Henüz yok:** Alternate State'te boş set, yorumlanamayan tarih metni ve döngüsel bağ (loosely coupled) kuralları.

**Öneriler ve D16 (1.9):**

- **Tek doğru yazım varsa** bulgu tek öneri gösterir. **Doğru yazım amaca bağlıysa** (A10, E16, F1, G4, H5, H11, I6, I7 gibi) her amaç için ayrı öneri yazar. Öneri bir varsayıma dayanıyorsa ya da rakamı değiştirebiliyorsa altında bu yazar.
- **Veri modeline bağlı öneriler** (D14, E11, E14, E16, J10) yalnız modelde gereken alan bulunursa yazılır; bulunmazsa neyin eksik olduğu yazar.
- **A9 ve J5'te hazır öneri yoktur:** eksik sonucun ne olduğu ve tablonun neden boş kaldığı app'ten anlaşılmaz. Bulgu bunu söyler.
- **D16:** `Sum`, `Avg`, `Median`, `Min` ve `Max` içinde sabitle çarpma ya da bölme. Sabit; sayı, tek değer veren `$(=…)` ya da sayı tutan değişkendir. `Sum(X+1)`, `Sum(100/X)`, `Count`, koşul içindeki sayılar ve `Min`/`Max` içinde eksi sayı ya da değişken yazılmaz. Önemi Bilgi'dir, hız farkı ölçülmedi.

- J1-J3 app'teki bütün nesneleri görmeyi gerektirir; tek nesne bile okunamazsa çalışmaz.

**Yanlış kullanılan parametreler, K1-K16 (1.17):**

Hata vermeden yanlış rakam üreten parametreler. Hepsi Qlik belgesine dayanır, gerçek Engine'de ölçülmedi. K10 Uyarı, ötekiler Kritik. Yazımdan kesin anlaşılmayan durum yazılmaz:

- **K1** yalnız 0 ya da boş metin sayıldığında, **K2** yalnız sıra olamayacak değerde yazılır; `Max(X,2)`, değişken ve sıra numarası tutan alan (`Sira`, `No`) yazılmaz.
- **K3** yalnız modelin sayısal değil dediği alanda ve yedek değer de metinse. `Alt(Kod,0)` yazılmaz.
- **K4** yıldız metnin başında ya da sonundaysa. **K5** yalnız 2, 3 ve 4; boyutta ve saat, gün, süre, yaş gibi aralığa bölünen değerlerde yazılmaz.
- **K6** yalnız saat taşıdığı bilinen alanda ve oranlarda; 0 ile karşılaştırma yazılmaz. **K9** adı dönem sonu anlatan alanda yazılmaz.
- **K8** `Age` için alan adına bakar (doğum, başlangıç, açılış, giriş). **K10** yalnız alan, ölçü ya da nesne adında bakiye veya stok geçiyorsa.
- **K12** yalnız tek sözcükte; sayıya çevrilen ya da adı tutar anlatan alanda yazılmaz. **K14** yalnız ölçü sayısını aşan numarada. **K15** yalnız değerler farklıysa; yalnız sırası farklı liste yazılmaz.
- **K16:** çağrıda verilmeyen `$2`, Qlik'te olduğu gibi açılmış ifadede de yazı olarak görünür.

**Önbellek ve benzer ifadeler (10M satır, Engine 12.2386.21):**

- Aggr'ın ara tablosu, birebir aynı yazılmışsa başka bir ifadenin içinde de önbellekten gelir (P35). Parçaları master measure yapmanın ayrı bir etkisi yok, kazanç aynı yazımdan geliyor (P38). Bu yüzden C3, ortak Aggr'ı tek değişkene almayı önerir; yazımı farklıysa iki nesne yeter, aynıysa ayardaki sınır geçerlidir.
- Aggr'sız ölçüde önbellek yalnız nesnenin tamamı aynıysa tuttu: başka boyut, yandaki ölçü ya da sayı biçimi yeniden hesaplattı (P37, P39). Bu yüzden Aggr'sız ifadeyi hız için parçalamak önerilmez.
- Ortak Aggr, grafiklerin boyutu farklı olsa da önbellekten geldi (P44: 5,4 sn yerine 0,15 sn). Yalnız boşluğu farklı yazılınca baştan hesaplandı. Aggr'sız iki ağır hesaplamanın toplamı, parçaları önceden hesaplanmış olsa da baştan hesaplandı (P43).
- Seçimden sonra kayıtları bulmak (P45): aynı tabloda yaklaşık 20 ms, 2,5 milyon satırlık bağlı tablodan 115 ms, üç küçük tablo öteden 20 ms. Belirleyici olan tablo sayısı değil, aradaki tablonun büyüklüğü.
- Bu süreler geniş seçim içindir. Seçim 10 milyon kayıttan yaklaşık 5.000'ini bıraktığında ağır hesaplamalar da ucuzladı, seçimi kaldıran set'ler ise bütün tablonun bedelini ödedi:
  - Aggr 9 ms, set seçimi kaldırınca 5.566 ms; metin birleştirme 5 ve 5.000 ms; düz toplam 3 ve 21 ms (P46). Pivotta `Pick` 35 ve 4.591 ms (P47).
  - `{1}` ile yazılan Aggr ilk seçimde 5,4 sn, sonraki seçimlerde yaklaşık 1,5 sn sürdü: sonucun bir kısmı önbellekten geliyor.
  - Kayıt bulma kısaldı: aynı tabloda ölçülemeyecek kadar kısa, bağlı büyük tablodan yaklaşık 26, üç tablo öteden yaklaşık 19 ms (P48).

**Range, Alt, Coalesce ve benzerleri, A15 (1.11, 1.13):**

- `RangeSum`, `RangeMax`, `RangeOnly` ve öteki Range fonksiyonlarının içindeki hesaplamalar. Bu fonksiyonlar bütün değerlerini istediği için her hesaplama çalışır. RangeOnly'de seçilmeyen ağır hesaplamanın da çalıştığı ölçüldü (P34); yalnız filtresi farklı düz toplamlarda belirgin fark görülmedi (P33). Tamamen farklı hesaplamalarda `RangeSum` ile `+` aynı sürdü (P40). Pivot testleri genel toplam satırını ölçer, ara toplamı ölçmez.
- **Yalnız filtre değeri farklı** hesaplamalar (en az 2) tek hesaplamada birleştirilir. Aynı değer iki toplamda da geçiyorsa birleştirilmez: bugünkü ifade o değeri iki kez sayar.
- **Her değer kendi koşuluna bağlıysa** (`RangeOnly(If(v=1, …), If(v=2, …))`) `$(=If(…))` önerilir; içinde Aggr varsa Kritik.
- **Birbirinden farklı** hesaplamalar 3'ten başlayarak yazılır (Kural ayarları'ndan değişir). Hepsi aynı tablodaki alanların aynı filtreli toplamıysa script'te hazır kolon önerilir.
- **Pivot toplamı** (1.12): `If(Dimensionality()=0, RangeSum(F1, F2, …), detay)` ve `Pick(1+Dimensionality(), …)` ayrı incelenir. Ara toplam düzeyleri de (`Dimensionality()=1`, `<2`, iç içe `If`, `SecondaryDimensionality()`) aynı bulguda toplanır; hangi dalın toplam, hangisinin detay olduğu koşullar her düzey için hesaplanarak bulunur. Uyan öneriler birlikte yazılır:
  - Detay bütün satırlarda aynı hesaplamaysa: `Sum` ve `Count` için yalnız o hesaplama (toplamı pivot bulur), ortalama, oran, tekil sayım için `Sum(Aggr(…))`.
  - Satırlar yalnız filtre değeriyle ayrılıyorsa: satır adını filtre değerine bağlayan script tablosu ve tek hesaplama; model değişmeyecekse toplamdaki hesaplamaların birleşmiş hali.
  - Hesaplamalar farklı ama toplanabiliyorsa özet tablo taslağı, toplanamıyorsa nedeni.
  - Detaydaki bir hesaplama toplamda aynı şekilde yoksa ya da yazımı farklıysa bulgu bunu da söyler.
  - Ölçüldü: detaydaki formülleri toplamda birebir yeniden yazmanın ek yükü %4 (P41); yalnız filtreyle ayrılan satırlarda düz toplam 2 kat hızlı (P42). Asıl kazanç, detaydaki `Pick`'i kaldıran model önerisindedir; o kazanç ölçülmedi.
- **Range'e benzeyenler** (1.13): gerekmeyen hesaplamayı da çalıştırdıkları ölçüldü (P49, P50: hafif hesaplama 6 ms, bu yazımların hepsi yaklaşık 5,5 sn, `$(=…)` ile 7 ms). Önemleri Uyarı, içlerinde Aggr varsa Kritik (1.13.1). `MixMatch` ve `WildMatch` ayrıca ölçülmedi, `Match` gibi sayılır.
  - `Alt`, `Coalesce`: yedek değerleri de hesaplama olanlar. Aggr yoksa ayardaki sınırdan, Aggr varsa ya da her değer kendi koşuluna bağlıysa 2 hesaplamadan sonra yazılır. `Alt(Sum(X), 0)` yazılmaz.
  - `Match`, `MixMatch`, `WildMatch`: karşılaştırılan değerleri hesaplama olanlar.
  - Koşulla çarparak seçme: `(v=1)*Sum(A)+(v=2)*Sum(B)`. Qlik'te doğru -1 olduğu için `$(=If(…))` önerisi işareti korur.
  - `and`/`or`: seçime bakan koşulun yanında Aggr'lı koşul.
- **Set seçimi kaldırıyorsa** (1.13.1): B3, B4, C1, C4, C5 ve D11 bulguları ile içinde Aggr olan E9, `{1…}` ya da `<Alan=>` altında Kritik olur ve nedeni bulguda yazar; zaten Kritik olan B2'ye yalnız not düşülür. Dayanağı P46. Yalnız dönem alanı boşaltılmışsa (`<Ay=>`) yükseltilmez: önceki dönem hesaplamasında olağandır ve öteki seçimler kayıtları yine daraltır. İfadenin başına yazılan set, içteki Aggr'a geçip geçmediği ölçülmediği için sayılmaz. Önem Kural ayarları'ndan sabitlenmişse o geçerlidir.
- **Eski `NumSum`, `NumAvg`, `NumCount`, `NumMax`, `NumMin`** Range gibi incelenir (1.13).
- **Satıra göre hesaplama seçme** (A7, A14): hesaplamalardan birinde Aggr varsa Kritik (1.13), çünkü seçilmeyen ağır hesaplamanın da çalıştığı ölçüldü (P04).
- Yazılmaz: `RangeSum(Above(…))`, toplamın içindeki `Sum(RangeSum(A,B))`, `$(=…)` içinde bir kez hesaplananlar.

### Sınıflandırma ve öncelik (1.15)

| Etiket | Soru | Değerler |
|---|---|---|
| Önem | Sorun ne kadar zararlı? | Kritik, Uyarı, Bilgi |
| Etki | Neyi bozuyor? | Doğruluk, Hız, Bakım |
| Fayda | Düzeltince ne kazanılır? | Yüksek, Orta, Düşük |
| Kolaylık | Düzeltmek ne kadar iş? | Kolay, Orta, Zor |
| Öncelik | Hangisinden başlanır? | 1 Hemen, 2 Planla, 3 Fırsat olursa |

Öncelik, fayda ile kolaylığın birlikte okunmasıdır; önemi değiştirmez:

| | Kolay | Orta | Zor |
|---|---|---|---|
| **Yüksek fayda** | 1 | 1 | 2 |
| **Orta fayda** | 1 | 2 | 3 |
| **Düşük fayda** | 2 | 3 | 3 |

- **Fayda:** Yüksek, rakamın yanlış çıkabildiği ya da çok büyük hız farkı ölçülen kurallar; Orta, daha küçük fark; Düşük, bakım ya da ölçülmemiş küçük kazanç. Bulgu kuralın olağan öneminden yukarı ya da aşağı çıktıysa fayda da onunla kayar; Kritik bulgunun faydası her zaman Yüksek'tir. Kural ayarlarından değiştirilen önem faydayı etkilemez.
- **Kolaylık:** Kolay, yalnız ifade ya da nesne ayarı değişir; Orta, ifade değişir ve rakam kontrol edilir; Zor, script ya da model değişir. Kolay bir kuralda o ifade için öneri yazılamadıysa Orta, zor bir kuralda hazır ifade önerisi varsa yine Orta olur.
- **Başlangıç değerleri** `server/src/kural/oncelik.ts` içindedir ve ölçüm değil, sınıflandırma kararıdır. Kural ayarlarında kural başına sabitlenebilir ("Hep Yüksek" gibi).
- **Öncelik sekmesi:** birlikte düzelen bulgular (aynı değişken, aynı ana öğe, aynı model işi) tek satırdır; aynı öncelikte tek düzeltmeyle en çok nesneyi iyileştiren önce gelir. Elle yazılmış aynı ifadeler ayrı ayrı düzeltildiği için birleştirilmez. Onaylı bilinçliler girmez.
- **Ayrıştırılamadı** ve **Dinamik ifade** önem değil ifade sınıfıdır; fayda, kolaylık ve önceliği yoktur.
- Etiket adları ve ekrandaki açıklamaları tek yerdedir: `web/src/suz.ts`, `SINIF_AD`, `SINIF_BILGI` ve yanındaki listeler. Ekrandaki öncelik tablosu hesaplamayı yapan koddan çizilir.

### Seçime bağlı ifadeler modele taşınmaz

Taşınacak parçada seçim fonksiyonu, `$(=…)` ya da `=` ile başlayan değişken varsa parça "Modele taşınacaklar"a girmez. Aggr ve toplamlar seçimle değiştiği için onlar da girmez. İstisna: bütün toplamlar `{1<…>}` ile ve sabit değerlerle yazılmışsa (E9 ve C1-C3) **ve** app'te section access yoksa. Section access bilgisi app metadata'sındaki `has_section_access` alanından gelir; gelmezse var sayılır.

Önerilen ifadeler taslaktır; uygulamadan önce eski ve yeni rakamı karşılaştırın.

## Sınırlar

- Hesaplama süresi ölçülmez; app verisiz açıldığı için bulgular ifadenin yapısına dayanır.
- `$(=…)` içindeki hesaplamanın sonucu bilinmez; o kısım yer tutucu sayılır.
- Ayrıştırılamayan ifadeler kurallardan geçmez; ayrı kategoride listelenir.
- Eklentilerin (extension) kendi alanlarında tuttuğu ifadeler, alan adı tanınmıyorsa atlanabilir.
- Mashup'ta kullanılan ve kullanılmayan nesneler ayrılmaz.
- Kuralların dayandığı Qlik davranışlarının bir bölümü `kural-testi.js` ile gerçek Engine'de ölçüldü (12.2386.21). Uygulamanın okuma tarafı yalnız kısmen doğrulandı: Engine, QRS ve metadata çağrıları belgelere göre yazıldı ve yerel sahte bir sunucuyla sınandı. İlk kurulumda `baglanti-test.js` bunun için var. Son değiştirenin QRS'teki `app/object` kaydından gelişi de aynı şekilde doğrulanmalı.

## Gelecek planı

- Okunan ifadeleri ve bulguları TFS'e aktarıp değişikliği oradan izlemek (qlik-task-akis için de).
- Nesnenin mashup'ta kullanılıp kullanılmadığını bir servisten alıp göstermek.

## Güncelleme

`dataDir`, sertifikalar ve `local.json` kod klasörünün dışında tutulursa (`CONFIG_FILE` ile) yeni sürüm yeni klasöre açılır; okunan ifadeler, bilinçli işaretleri ve kural ayarları korunur.

Tek dosyalık paket: `npm run bundle`.
