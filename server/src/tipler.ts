/** Sunucu ile arayüzün ortak tipleri (tek kaynak) */
/** cozulemedi: ayrıştırılamayan ifade, kurallardan geçmedi */
/** dinamik: ifadenin bir parçası çalışma anında üretiliyor, elle bakılmalı; hata sayılmaz */
export type Onem = 'kritik' | 'uyari' | 'bilgi' | 'cozulemedi' | 'dinamik';
export type Fayda = 'yuksek' | 'orta' | 'dusuk';
export type Kolaylik = 'kolay' | 'orta' | 'zor';
/** 1 en önce; fayda ve kolaylıktan hesaplanır (kural/oncelik.ts) */
export type Oncelik = 1 | 2 | 3;
/** kuralın neyi koruduğu */
export type KuralTuru = 'hiz' | 'dogruluk' | 'bakim';

export interface Kural {
  id: string;
  grup: string;
  ad: string;
  onem: Onem;
  tur: KuralTuru;
  ornek: string;
  etki: string;
  aksiyon: string;
  /** ayrıştırılamayan ve dinamik ifadede yok */
  fayda?: Fayda;
  kolaylik?: Kolaylik;
}

// ---------- app'ten okunan ham veri ----------
export type Yer = 'Ölçü' | 'Boyut' | 'Sıralama' | 'Renk/öznitelik' | 'Başlık/metin' | 'Hesaplama koşulu' | 'Gösterme koşulu' | 'Sınırlama' | 'Değişken' | 'Arama';

export interface HamIfade {
  yer: Yer;
  etiket?: string;
  metin: string;
  /** nesnenin neresinde: "Ölçü 2: Tahsilat", "Boyut 1: Avukat" ya da özellik yolu (title, showCondition) */
  konum?: string;
  /** ana ölçü/boyuttan geliyorsa adı */
  kutuphane?: string;
  /** ölçünün toplam satırı ayarı (qAggrFunc); otomatikse boş */
  toplamTuru?: string;
  /** ölçünün sayı biçimi deseni; otomatikse boş */
  bicim?: string;
}
export interface HamBoyut {
  /** "boş değerleri göster" kapalı (qNullSuppression) */
  bosGizli?: boolean;
  etiket?: string;
  /** alan adları ya da =ifade (drill-down'da birden çok) */
  alanlar: string[];
  kutuphane?: string;
}
/** Sayfada durmayan öğe türü; alan: veri modeli alanı (J kuralları) */
export type OgeGrubu = 'anaOlcu' | 'anaBoyut' | 'anaNesne' | 'degisken' | 'yerImi' | 'alan';
/** Yer iminin sakladığı seçim. Seçili değerlerin kendisi okunmaz (veri içerir), yalnız sayısı ve arama metni */
export interface YerImiSecimi {
  /** alternatif durum adı; varsayılan durumda boş */
  durum?: string;
  /** alan adı ya da =ifade */
  alan: string;
  sayi?: number;
  arama?: string;
}
export interface HamYerImi {
  id: string;
  ad: string;
  aciklama?: string;
  secimler: YerImiSecimi[];
}
export interface HamNesne {
  id: string;
  tip: string;
  baslik: string;
  sayfaId?: string;
  sayfa?: string;
  hiperkup: boolean;
  hesaplamaKosulu: boolean;
  kolon: number;
  boyutlar: HamBoyut[];
  ifadeler: HamIfade[];
  /** nesne bir ana görselleştirmeden geliyorsa */
  anaNesne?: string;
  grup?: OgeGrubu;
}
export interface HamDegisken {
  ad: string;
  tanim: string;
  /** Qlik'in ayrılmış/biçim değişkeni */
  sistem?: boolean;
}
export interface ModelAlani {
  ad: string;
  tablolar: string[];
  farkli: number;
  sistem?: boolean;
  /** alanın değerlerinin bellekte kapladığı yer (byte_size) */
  bayt?: number;
  sayisal?: boolean;
  /** boş olmayan kayıt sayısı; yalnız tek tablodaki alanda anlamlı, bilinmiyorsa boş */
  dolu?: number;
  /** alanda her zaman tek değer seçili */
  tekSecim?: boolean;
  /** $date / $timestamp etiketi; etiket okunamadıysa boş */
  tarih?: 'tarih' | 'zaman' | 'degil';
}
export interface ModelTablosu {
  ad: string;
  /** okunamadıysa boş */
  satir?: number;
}
export interface Model {
  alanlar: ModelAlani[];
  tablolar: ModelTablosu[];
  /** app'te section access var mı; bilinmiyorsa boş (var sayılır) */
  sectionAccess?: boolean;
}
export interface AppIcerik {
  nesneler: HamNesne[];
  degiskenler: HamDegisken[];
  anaOlculer: { id: string; ad: string; ifade: string }[];
  anaBoyutlar: { id: string; ad: string; alanlar: string[] }[];
  yerImleri: HamYerImi[];
  /** nesne özelliklerinde tek başına yazılmış metinler: liste kutusu alanları, eklentilerin alan ayarları */
  gecenAlanlar?: string[];
  model?: Model;
  modelHata?: string;
  /** ifade metni → Engine CheckExpression sözdizimi hatası */
  sozdizimi?: Record<string, string>;
  /** denetlenmeyen kişisel ve topluluk sayfalarının sayısı; içerikleri okunmaz */
  disSayfa?: number;
  /** okunamayan nesne sayısı ve ilk hata */
  okunamayan?: { sayi: number; ilk: string };
}

// ---------- denetim sonucu ----------
export interface Oneri {
  /** hangi durumda geçerli */
  niyet?: string;
  /** ayrı ayrı kopyalanan metinler: ifade, değişken tanımı, sayı biçimi, script */
  parcalar: { ad?: string; metin: string; /** ifade değil: script, ayar, ad */ duz?: boolean }[];
  /** dayandığı varsayım, rakamın değişip değişmeyeceği */
  uyari?: string;
}
export interface Bulgu {
  id: string;
  kural: string;
  onem: Onem;
  nesneId: string;
  /** Sonuc.ifadeler içindeki sıra; nesne ayarı bulgularında yok */
  ifade?: number;
  /** sorunlu parça (değişkenler açılmış) */
  parca: string;
  /** açılmış ifade metnindeki yeri */
  bas?: number;
  son?: number;
  /** parça bir değişkenin içinden geliyorsa adı */
  degisken?: string;
  /** bu duruma özel açıklama */
  aciklama: string;
  /** D7, D8: bulgunun ait olduğu boyut (aynı ölçünün bulguları listede ayırt edilsin) */
  boyut?: string;
  /** bu ifadeye özel öneri (yeniden yazım) */
  oneri?: string;
  /** rakamı değiştirebilen, bir varsayıma ya da ifadenin amacına bağlı öneriler; birden çoksa kullanıcı amacına göre seçer */
  oneriler?: Oneri[];
  /** hazır öneri neden yazılamadı, ne eksik */
  oneriYok?: string;
  /** script'e taşınamama nedeni. secim: seçime bağlı · yetki: seçimden bağımsız ama section access var ya da bilinmiyor */
  tasinmaz?: 'secim' | 'yetki';
  /** app genelinde aynı parçayı tanıyan anahtar */
  anahtar: string;
  /** ayrıştırılamayan ve dinamik ifadede yok */
  fayda?: Fayda;
  kolaylik?: Kolaylik;
  oncelik?: Oncelik;
  /** aynı değişken, ana öğe ya da model işiyle birlikte düzelen bulgularda ortak anahtar */
  duzeltme?: string;
  /** nesneler arası bulgularda ilgili diğer nesneler */
  ilgili?: string[];
  bilincli?: Isaret;
}
/** Bulgunun dayandığı yazım: işaret verildiği anda saklanır, değişince işaret yeniden onaya düşer */
export interface Dayanak {
  nesne: string;
  /** ifadenin nesnedeki yeri */
  yer?: string;
  /** ifade, yazıldığı gibi */
  metin?: string;
  /** ifadeye giren bütün değişkenlerin tanımları */
  tanimlar?: Record<string, string>;
  /** ifadesi olmayan bulguda nesnenin ya da alanın tanımı (NesneOzet.ozellik) */
  ozellik?: Record<string, string>;
}
/** İşaretin geçerli olduğu yazım; onay ve red yalnız sonradan ayrıca karara bağlandıysa dolu */
export interface IsaretYeri extends Dayanak {
  red?: true;
  onay?: Karar['onay'];
}
/** Bulgunun üzerindeki işaret */
export interface Isaret extends Omit<Karar, 'yerler'> {
  /** onaylayanın gördüğü yazımın özeti */
  ozet?: string;
  /** işaretten sonra değişen yazım; eski boşsa bu yer işaret verildiğinde yoktu */
  degisim?: { eski?: Dayanak; yeni: Dayanak; onayliydi: boolean };
}
export interface IfadeOzet {
  nesneId: string;
  yer: Yer;
  etiket?: string;
  /** nesnenin neresinde: "Ölçü 2: Tahsilat", "Boyut 1: Avukat" ya da özellik yolu (title, showCondition) */
  konum?: string;
  /** yazıldığı gibi */
  metin: string;
  /** değişkenler açılmış (yalnız farklıysa) */
  acik?: string;
  kutuphane?: string;
  degiskenler?: string[];
  /** ifadeye doğrudan ya da başka değişken içinden giren bütün değişkenler */
  dayandigi?: string[];
  /** ayrıştırıcı çözemedi (Engine de doğrulamadı) */
  cozulemedi?: string;
  /** $(…) ile üretilen parça önceden bilinemiyor */
  dinamik?: string;
  /** iç içe değişken katmanı (1: yalnız düz değişken); değişken yoksa boş */
  katman?: number;
  /** $(=If(…,'Sum(A)','Sum(B)')) gibi metin seçen açılımların bütün olası yazımları; l en çok 20 tane */
  olasi?: { l: string[]; n: number };
}
export interface NesneOzet {
  id: string;
  tip: string;
  baslik: string;
  sayfaId?: string;
  sayfa?: string;
  boyutlar: string[];
  /** yazımında değişken olan boyutlar */
  boyutTanim?: { ad: string; tanim: string }[];
  anaNesne?: string;
  ifadeSayisi: number;
  /** ifadesi olmayan bulguların dayandığı tanım: boyutlar, ölçü sayısı; alanda tablo ve tür */
  ozellik?: Record<string, string>;
  /** sayfada durmayan öğe; aşağıdakiler yalnız bunlarda dolu */
  grup?: OgeGrubu;
  /** değişkenin tanımı, ana ölçünün ifadesi, ana boyutun alanları */
  tanim?: string;
  /** öğeyi kullanan nesne ve öteki öğeler */
  kullanan?: string[];
  secimler?: YerImiSecimi[];
  aciklama?: string;
  /** grup = alan */
  alan?: { tablolar: string[]; farkli: number; bayt?: number };
}
export interface ModelIsi {
  anahtar: string;
  kural: string[];
  onem: Onem;
  tur: 'Kolon' | 'Bayrak' | 'Eşleme' | 'Özet tablo' | 'Takvim' | 'Alan taşıma' | 'İlişki' | 'Anahtar';
  parca: string;
  /** script satırı taslağı */
  script?: string;
  not?: string;
  alanlar: string[];
  nesneler: string[];
  bulgular: string[];
}
export interface Sayilar {
  kritik: number;
  uyari: number;
  bilgi: number;
  cozulemedi: number;
  dinamik: number;
  /** onaylanmış bilinçli işaretler; yukarıdaki sayılara girmez */
  bilincli: number;
  /** onay bekleyen işaretler; yukarıdaki sayılara da girer */
  bekleyen: number;
}
/** Kullanıcının bu app'teki rolü */
export interface AppYetkisi {
  /** bulguyu bilinçli işaretleyebilir */
  isaretler: boolean;
  /** işareti onaylar ya da reddeder */
  onaylar: boolean;
}
/** Bütün app'lerde arama: bulgusu olan nesneler. Onaylı bilinçli bulgular yok */
export interface AramaNesnesi {
  id: string;
  baslik: string;
  tip: string;
  sayfa?: string;
  /** [kural, önem, bulgu sayısı, onay bekleyen, öncelik, fayda, kolaylık]; son üçü sınıflarda yok */
  b: [string, Onem, number, number, Oncelik?, Fayda?, Kolaylik?][];
}
export interface AramaDizini {
  appler: Record<string, AramaNesnesi[]>;
}
export interface Sonuc {
  ortam: string;
  app: AppOzet;
  nesneler: NesneOzet[];
  ifadeler: IfadeOzet[];
  bulgular: Bulgu[];
  modelIsleri: ModelIsi[];
  sayilar: Sayilar;
  /** model okunamadıysa neden; modele bakan kurallar atlanır */
  modelHata?: string;
  modelOzet?: { tablo: number; alan: number };
  cozulemeyen: number;
  /** ifadelerde geçen değişkenlerin tanımları; ekrandaki katman gösterimi bunlarla açar */
  degiskenTanimlari: Record<string, string>;
  /** ekrandaki kullanıcının rolü */
  yetki?: AppYetkisi;
  okunamayan?: AppIcerik['okunamayan'];
}
export interface AppOzet {
  id: string;
  ad: string;
  stream?: string;
  sahip?: string;
  /** ifadeleri taşıyan nesnelerde son değişikliği yapan kişi */
  degistiren?: string;
  sonYukleme?: string;
  degisti?: string;
  boyut?: number;
  /** son denetim */
  okundu?: string;
  sayilar?: Sayilar;
  nesne?: number;
  ifade?: number;
  modelIsi?: number;
  modelHata?: string;
  /** beklemede: sırada · okunuyor · hata · tamam · yok: hiç okunmadı (kapsam dışı) */
  durum: 'yok' | 'beklemede' | 'okunuyor' | 'tamam' | 'hata';
  hata?: string;
  /** değişti ama yenisi henüz okunmadı */
  eski?: boolean;
  /** yayımlanmamış (kişisel çalışma alanında) */
  yayimsiz?: boolean;
  /** yayımlanmamış app, isteyerek okundu; kendiliğinden yenilenmez */
  istek?: boolean;
}
/** Yayımlanmamış, henüz denetlenmemiş app */
export interface AdayApp {
  id: string;
  ad: string;
  sahip?: string;
  degisti?: string;
  sonYukleme?: string;
}

export interface Karar {
  kapsam: 'nesne' | 'app';
  not: string;
  kim: string;
  zaman: string;
  /** bekliyor: onaya kadar hata sayılır · onayli: sayılardan düşer · red: hata olarak kalır. Boşsa (eski kayıt) bekliyor */
  durum?: 'bekliyor' | 'onayli' | 'red';
  /** onaylayan ya da reddeden */
  onay?: { kim: string; zaman: string; not: string };
  /** işaretin verildiği yazımlar; 1.10 öncesi işaretlerde ilk okumada doldurulur */
  yerler?: IsaretYeri[];
}
export interface Limitler {
  /** A4: kaç kademe iç içe If gruplama sayılır */
  ifKademe: number;
  /** A14: kaç kademeden sonra derin sayılır */
  derinIf: number;
  /** A15: Range, Alt, Coalesce, Match içinde kaç hesaptan sonra (birleşebilen ya da koşula bağlı olanlarda 2) */
  rangeHesap: number;
  /** C3: aynı Aggr kaç nesnede olunca bulgu */
  aggrNesne: number;
  /** D7: boyut ile ölçü arasındaki tablo, D1: ölçünün dışındaki tablo kaç satırdan sonra büyük */
  buyukTablo: number;
  /** B3: boyuttaki metin işlemede alanın tablosu kaç satırdan sonra Kritik */
  metinSatir: number;
  /** E7: kaç alanda sabit koşul */
  sabitAlan: number;
  /** E8: alanda bu kadar farklı değerden sonra Bilgi yerine Uyarı */
  aramaDeger: number;
  /** G2: birebir aynı ifade kaç nesnede olunca bulgu */
  ayniNesne: number;
  /** I1: kaç kolondan sonra */
  tabloKolon: number;
  /** I1, I7: tablonun boyutunda bu kadar farklı değerden sonra */
  tabloDeger: number;
  /** I7: kaç boyuttan sonra kayıt düzeyinde liste sayılır */
  kayitBoyut: number;
  /** J10: tablo kaç satırdan sonra */
  seyrekSatir: number;
  /** J10: dolu kayıt en çok yüzde kaç */
  seyrekYuzde: number;
  /** J1, J4: alanda bu kadar farklı değerden sonra */
  ayrintiDeger: number;
  /** J3, D11: anahtarda bu kadar farklı değerden sonra */
  anahtarDeger: number;
}
export interface DenetimAyari {
  kapali: string[];
  onem: Record<string, Onem>;
  fayda: Record<string, Fayda>;
  kolaylik: Record<string, Kolaylik>;
  limit: Limitler;
}
export interface TaramaDurumu {
  /** tarama aralığı (dk) */
  dakika: number;
  sonOkuma?: string;
  hata?: string;
  /** sırada bekleyen + okunan app sayısı */
  kalan: number;
  /** Qlik'e gidilmeden yeniden denetlenen app sayısı: açılışta, kural ya da ayar değişince */
  hesaplanan?: number;
  okunan: string[];
  toplam: number;
  /** son turda tam okunan / yalnız modeli yenilenen app sayısı */
  sonTur?: { tam: number; model: number };
  uyari?: string;
}
export interface AppListesi {
  ortam: string;
  kaynak: 'qlik' | 'mock';
  surum: string;
  tarama: TaramaDurumu;
  appler: AppOzet[];
  /** kullanıcının Qlik yetkisi alınamadı: liste eksik ya da eski olabilir */
  yetkiHata?: string;
  hubUrl?: string;
}

/** Kuralın gerçek Qlik'te ölçülen etkisi (kök klasördeki kural-kanit.json) */
export interface KanitKosusu {
  id: string;
  ad?: string;
  /** kaçıncı test seti */
  test?: number;
  tarih: string;
  engine: string;
  /** hız testinin satır sayısı */
  satir?: number;
}
export interface KanitSatiri {
  rol: 'hatali' | 'dogru' | 'referans';
  /** yazımın kısa adı */
  ad?: string;
  boyutlar?: string[];
  ifade: string;
  sonuc?: string | null;
  /** ortanca süre */
  ms?: number | null;
  ilkMs?: number | null;
  enAzMs?: number | null;
  enCokMs?: number | null;
  /** bellek testinde */
  kb?: number | null;
}
export interface KuralKaniti {
  aciklama?: string;
  /** kismen: başka kuralın testi dolaylı gösteriyor */
  olcum?: 'olculdu' | 'kismen' | 'olculmedi';
  ornek?: { yanlis?: string; dogru?: string };
  /** ölçümün özeti; ölçülmediyse nedeni */
  sonuc?: string;
  tablolar?: { ad: string; kolonlar: string[]; satirlar: (string | number | null)[][] }[];
  /** örnek verinin tarifi */
  veri?: string;
  kanit?: { kosu: string; test: string; ad: string; tur?: 'dogruluk' | 'hiz' | 'onbellek' | 'bellek'; kosul?: string; satirlar: KanitSatiri[]; yorum?: string }[];
}
export interface KanitDosyasi {
  kosular: KanitKosusu[];
  kurallar: Record<string, KuralKaniti>;
  /** dosya yoksa ya da bozuksa */
  hata?: string;
}

// ---------- ifadelerde arama ----------
export type AramaGorunumu = 'fn' | 'kosul';
export interface IfadeAramaIstegi {
  /** her satır: fonksiyon kullanımı ya da set koşulu */
  gorunum: AramaGorunumu;
  /** alan → seçili değerler */
  secim: Record<string, string[]>;
  /** ifade metninde geçen yazı */
  q?: string;
  /** yapı sorgusu; içinde ?? varsa oraya gelen değerler sıklıklarıyla döner */
  yapi?: string;
  /** değerleri istenen alanlar; ara: listesi kırpılan alanda sunucuda arama */
  alanlar?: string[];
  ara?: Record<string, string>;
  /** istenen satırlar */
  bas?: number;
  enCok?: number;
  /** son tıklanan değer: hiçbir satır kalmıyorsa onunla çelişen seçimler kaldırılır */
  son?: { alan: string; deger: string };
}
export interface AramaDegeri {
  deger: string;
  /** değerden farklıysa görünen ad */
  ad?: string;
  /** 0: öbür süzgeçlere uymuyor */
  sayi: number;
}
export interface AramaSayilari {
  kullanim: number;
  ifade: number;
  nesne: number;
  app: number;
  yazim: number;
}
export interface AramaSatiri {
  app: { id: string; ad: string };
  nesne: { id: string; baslik: string; tip: string; sayfa?: string; grup?: true };
  yer: string;
  konum?: string;
  metin: string;
  bas: number;
  son: number;
  durum: string;
  kural?: string[];
  kaynak: string;
  /** değişken ve ana öğe tanımında: kaç ifade ve nesnede kullanılıyor */
  cagiran?: number;
  cagiranNesne?: number;
  fn: string;
  nit: string[];
  kosul?: { alan: string; op: string; tur: string; dtur: string[]; deger: string[] };
}
export interface IfadeAramaSonucu {
  /** çelişen seçimler kaldırıldıysa yeni seçim */
  secim: Record<string, string[]>;
  sayilar: AramaSayilari;
  /** alanın değerleri, toplam: kırpılmadan önceki sayısı */
  alanlar: Record<string, { l: AramaDegeri[]; toplam: number }>;
  satirlar: AramaSatiri[];
  /** seçili app'lerde tamamı okunamayan ifade sayıları */
  eksik: { deger: string; sayi: number }[];
  /** dizini henüz hazır olmayan app sayısı */
  hazirlanan: number;
  /** yapı sorgusunun süre yetmediği için henüz bakamadığı app sayısı; aynı istek yinelenince sürer */
  kalan?: number;
  /** ?? yerine gelen değerler, kalıp olarak yazılmış */
  delik?: AramaDegeri[];
}
