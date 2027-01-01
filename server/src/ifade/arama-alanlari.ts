/** İfade arama ekranının süzgeç alanları: sunucu sayar, arayüz gösterir (tek kaynak) */
export type AramaBolumu = 'Fonksiyon' | 'Parametre' | 'İçerik' | 'Set analysis' | 'Set koşulu' | 'Aynı ifadede' | 'Yer' | 'App';
/** app, ifade: satırın bulunduğu yer · fn: fonksiyon kullanımı · kosul: set analysis içindeki tek koşul */
export type AramaSeviyesi = 'app' | 'ifade' | 'fn' | 'kosul';
export interface AramaAlani {
  id: string;
  ad: string;
  bolum: AramaBolumu;
  seviye: AramaSeviyesi;
  /** bir satırda birden çok değeri olabilir */
  coklu?: true;
  /** hepsi: seçilenlerin tümü geçmeli · hic: seçilenlerin hiçbiri geçmemeli. Yoksa seçilenlerden biri yeter */
  kip?: 'hepsi' | 'hic';
  aciklama?: string;
  /** değerler sayı sırasıyla */
  sayi?: true;
}
const alan = (bolum: AramaBolumu, seviye: AramaSeviyesi, l: [id: string, ad: string, ek?: Partial<AramaAlani>][]): AramaAlani[] => l.map(([id, ad, ek]) => ({ id, ad, bolum, seviye, ...ek }));
const coklu = true as const;

export const ARAMA_ALANLARI: AramaAlani[] = [
  ...alan('Fonksiyon', 'fn', [
    ['fn', 'Fonksiyon'],
    ['tur', 'Fonksiyon türü'],
    ['nit', 'Niteleyici', { coklu, aciklama: 'distinct, total gibi sözcükler; parametre sayısına girmez' }],
    ['derin', 'Derinlik', { sayi: true, aciklama: '1: en dıştaki fonksiyon' }],
    ['dis', 'Dışındaki fonksiyon', { coklu, aciklama: 'Fonksiyonu saran bütün fonksiyonlar, yalnız bir üstteki değil' }],
    ['ic', 'İçindeki fonksiyon', { coklu, aciklama: 'Her derinlikte; değişkenden gelenler de sayılır' }],
    ['kaynak', 'Yazıldığı yer', { aciklama: 'Doğrudan, $(=…) açılımında, $(=…) ile seçilen metinde ya da set içindeki aramada' }],
  ]),
  ...alan('Parametre', 'fn', [
    ['psay', 'Parametre sayısı', { sayi: true, aciklama: 'Set ifadesi ve niteleyiciler sayılmaz' }],
    ...[1, 2, 3, 4].flatMap((n): [string, string, Partial<AramaAlani>?][] => [
      [`p${n}`, n < 4 ? `${n}. parametre` : '4. ve sonraki parametreler', n < 4 ? {} : { coklu }],
      [`p${n}t`, n < 4 ? `${n}. parametrenin türü` : '4. ve sonrakilerin türü', n < 4 ? {} : { coklu }],
    ]),
  ]),
  ...alan('İçerik', 'fn', [
    ['alan', 'Parantezindeki alan', { coklu, aciklama: 'Set koşulundaki alanlar Set koşulu bölümündedir' }],
    ['degisken', 'Parantezindeki değişken', { coklu }],
  ]),
  ...alan('Set analysis', 'fn', [
    ['set', 'Set ifadesi'],
    ['kume', 'Küme sayısı', { sayi: true, aciklama: '{<…>+<…>} iki kümedir' }],
    ['kumeop', 'Kümeler arası işleç', { coklu }],
    ['kimlik', 'Set tanımlayıcısı', { coklu, aciklama: '$, 1, yer imi ya da alternatif durum' }],
    ['kosulsay', 'Set koşulu sayısı', { sayi: true, aciklama: 'Kaldırılan seçimler de sayılır' }],
    ['kaldirsay', 'Kaldırılan seçim sayısı', { sayi: true, aciklama: '<Alan=> biçimindeki koşullar' }],
  ]),
  ...alan('Set koşulu', 'kosul', [
    ['kalan', 'Koşulun alanı'],
    ['kop', 'Koşul işleci'],
    ['ktur', 'Statik / dinamik', { aciklama: 'Dinamik: değeri $ açılımından, başka alandan, P(), E() ya da hesaplamalı aramadan gelir' }],
    ['kdtur', 'Koşul değeri türü', { coklu }],
    ['kyazim', 'Koşul değeri yazımı', { coklu, aciklama: "'tek tırnak' birebir metin, \"çift tırnak\" aramadır" }],
    ['kdsay', 'Koşul değeri sayısı', { sayi: true }],
    ['kdeger', 'Koşul değeri', { coklu, aciklama: 'İfadede yazan değer; alanın verisi okunmaz' }],
    ['kic', 'Koşulun yeri'],
  ]),
  ...alan('Aynı ifadede', 'ifade', [
    ['birlikte', 'Aynı ifadede geçsin', { coklu, kip: 'hepsi', aciklama: 'Seçilen fonksiyonların tümü aynı ifadede geçer, iç içe olmaları gerekmez' }],
    ['haric', 'Aynı ifadede geçmesin', { coklu, kip: 'hic' }],
    ['ealan', 'Geçen alan', { coklu, aciklama: 'Fonksiyon dışında ve set koşulunda yazılanlar da' }],
    ['edegisken', 'Geçen değişken', { coklu, aciklama: 'Başka değişkenin içinden gelenler de' }],
  ]),
  ...alan('Yer', 'ifade', [
    ['yer', 'İfadenin yeri'],
    ['tip', 'Nesne tipi'],
    ['sayfa', 'Sayfa'],
    ['durum', 'Ayrıştırma durumu'],
    ['bulgu', 'Bulgusu var mı'],
    ['kural', 'Hata türü', { coklu }],
  ]),
  ...alan('App', 'app', [
    ['stream', 'Stream'],
    ['app', 'App'],
    ['sahip', 'Sahip'],
    ['degistiren', 'Son değiştiren'],
  ]),
];
export const ARAMA_ALANI = new Map(ARAMA_ALANLARI.map((a) => [a.id, a]));
/** Aynı adı taşıyan alanların değerleri ortaktır */
export const ARAMA_BOLUMLERI = [...new Set(ARAMA_ALANLARI.map((a) => a.bolum))];
/** Fonksiyonu olmayan ifadenin satırı */
export const FN_YOK = '(fonksiyon yok)';
/** {<…>} fonksiyonun içinde değil: {<…>} Sum(X) ya da yalnız set parçası tutan değişken */
export const DIS_SET = '(fonksiyon dışı set)';
