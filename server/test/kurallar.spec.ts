import { denetle, VARSAYILAN_AYAR } from '../src/kural/denetle';
import { KURALLAR } from '../src/kural/katalog';
import type { AppIcerik, DenetimAyari, HamNesne, Model, Yer } from '../src/tipler';

// Siparis (1) - SiparisDetay (çok) - Urun; Siparis - Musteri; Ada bağlantısız
const alan = (ad: string, farkli: number, ...tablolar: string[]) => ({ ad, farkli, tablolar });
const MODEL: Model = {
  tablolar: [
    { ad: 'Siparis', satir: 200_000 }, { ad: 'SiparisDetay', satir: 900_000 }, { ad: 'Urun', satir: 500 },
    { ad: 'Musteri', satir: 40_000 }, { ad: 'Kpi', satir: 5 },
  ],
  alanlar: [
    alan('SiparisNo', 200_000, 'Siparis', 'SiparisDetay'), alan('MusteriNo', 40_000, 'Siparis', 'Musteri'), alan('UrunNo', 500, 'SiparisDetay', 'Urun'),
    ...['Durum', 'Tip', 'Kanal', 'Yil', 'Ay', 'Sube', 'Bolge', 'Kod', 'Tarih', 'Kapanis', 'Hedef', 'Hesap', 'BuYil', 'Aciklama', 'SiparisTutari', 'A', 'B', 'X', 'Y', 'No', 'TutarMetin', 'SubeKod', 'SiparisTarihi', 'TeslimTarihi', 'Yas'].map((a) => alan(a, a === 'Aciklama' ? 150_000 : a === 'TeslimTarihi' ? 900 : 12, 'Siparis')),
    ...['Tutar', 'Adet', 'DetayTutari'].map((a) => alan(a, 5000, 'SiparisDetay')),
    ...['Urun', 'Fiyat', 'UrunGrubu'].map((a) => alan(a, 300, 'Urun')),
    ...['Ad', 'Soyad', 'Ulke'].map((a) => alan(a, 5000, 'Musteri')), alan('KpiAdi', 5, 'Kpi'),
  ],
};
const nesne = (id: string, o: Partial<HamNesne> & { olcu?: string; olculer?: [string, string][]; yer?: Yer }): HamNesne => ({
  id, tip: 'barchart', baslik: id, sayfa: 'S', hiperkup: true, hesaplamaKosulu: false, kolon: 2, boyutlar: [],
  ...o,
  ifadeler: [...(o.ifadeler ?? []), ...(o.olcu ? [{ yer: o.yer ?? ('Ölçü' as Yer), etiket: id, metin: o.olcu }] : []), ...(o.olculer ?? []).map(([etiket, metin]) => ({ yer: 'Ölçü' as Yer, etiket, metin }))],
});
const ic = (nesneler: HamNesne[], degisken: Record<string, string> = {}, model: Model | undefined = MODEL): AppIcerik => ({
  nesneler, degiskenler: Object.entries(degisken).map(([ad, tanim]) => ({ ad, tanim })), anaOlculer: [], anaBoyutlar: [], yerImleri: [], model,
});
const bul = (n: HamNesne | HamNesne[], v?: Record<string, string>, ayar?: DenetimAyari) => denetle(ic([n].flat(), v), ayar).bulgular;
const kurallar = (n: HamNesne | HamNesne[], v?: Record<string, string>) => [...new Set(bul(n, v).map((b) => b.kural))].sort();
const olcu = (x: string, v?: Record<string, string>) => bul(nesne('n', { olcu: x }), v);
const boyut = (x: string) => bul(nesne('n', { boyutlar: [{ alanlar: [`=${x}`] }], ifadeler: [{ yer: 'Boyut', metin: `=${x}` }] }));
const oneri = (x: string, kural: string, v?: Record<string, string>) => olcu(x, v).find((b) => b.kural === kural)?.oneri;

it('katalogda 53 kural var', () => expect(KURALLAR.length).toBe(53));

describe('ölçü kuralları', () => {
  it.each<[string, string]>([
    ['A1', "Sum(If(Durum='Açık', SiparisTutari))"],
    ['A2', 'Sum(If(Kapanis>Hedef, 1))'],
    ['A3', "Sum(If(WildMatch(Durum,'*Kredi*'), SiparisTutari))"],
    ['A3', "Sum(If(Durum like '*x*', SiparisTutari))"],
    ['A3', "Count({<Yil={$(=Max(Yil))}>} If(Match(Durum,'a','b')>0, No))"],
    ['A5', "Sum(Pick(Match(Kod,'A','B'),1,2))"],
    ['A6', "Pick(Match(vOlcu,'Tutar','Adet'), Sum(Tutar), Count(No))"],
    ['A6', "If('$(vOlcu)'='Tutar', Sum(Tutar), Count(No))"],
    ['A8', "Sum(Pick(Match(Kod,'A','B'), 1, 2))"],
    ['A9', "Pick(Match(Kod,'A','B','C'), 1, 2)"],
    ['A10', 'If(Sum(X)>0, Sum(X)/Sum(Y))'],
    ['B2', 'Count(distinct SubeKod & MusteriNo)'],
    ['B3', "Sum(If(Left(Hesap,2)='12', X))"],
    ['B4', "Count(ExtractRegEx(Aciklama,'[0-9]+'))"],
    ['B5', "Num(Sum(Tutar),'#.##0') & ' TL'"],
    ['C2', 'Sum(Aggr(Max(Aggr(Sum(X),Sube,Ay)),Sube))'],
    ['C4', 'Sum(Aggr(Sum(X), Sube))'],
    ['C5', 'Avg(Aggr(Sum(Tutar), SiparisNo))'],
    ['C6', 'Sum(X)/Aggr(NODISTINCT Sum(X), Bolge)'],
    ['C7', 'Max(Aggr(Sum(X), Year(Tarih)))'],
    ['C8', 'Sum(Aggr(RangeSum(Above(Sum(X),0,12)), Ay))'],
    ['D1', 'Sum(Adet*Fiyat)'],
    ['D1', 'Sum(If(BuYil, Tutar))'],
    ['D2', 'Count(distinct MonthName(Tarih))'],
    ['D4', 'Sum(Num#(TutarMetin))'],
    ['D5', 'Now()-Max(Tarih)'],
    ['D6', 'Sum(A+B)'],
    ['E1', 'Sum({<SiparisTarihi=TeslimTarihi>} X)'],
    ['E2', "Sum({<Urun={'*Kredi*'}>} X)"],
    ['E3', 'Sum({<Ulke={"TR"}>} X)'],
    ['E4', 'Sum({<Yil={2026}>} X)'],
    ['E5', "Sum({<MusteriNo={$(=Concat(distinct chr(39)&MusteriNo&chr(39),','))}>} X)"],
    ['E6', 'Sum({<Sube={$(=GetFieldSelections(Sube))}>} X)'],
    ['E7', "Sum({<Durum={'Açık'}, Tip={'K','T'}, Kanal-={'Test'}>} X)"],
    ['E8', 'Sum({<Aciklama={"*iptal*"}>} X)'],
    ['E8', 'Sum({<MusteriNo={"=Sum(Tutar)>1000"}>} X)'],
    ['H1', 'Sum(SilinmisAlan)'],
    ['H1', 'Sum(tutar)'],
    ['H1', 'Sum({<Yok={1}>} X)'],
    ['H1', 'Sum($(vYok))'],
    ['H2', 'If(Tarih>=vTarih, Sum(X))'],
    ['H5', 'Sum(Max(X))'],
    ['H6', "ApplyMap('Kod', Kod)"],
    ['H6', 'NumSum(Sum(A),Sum(B))'],
  ])('%s: %s', (k, x) => expect(olcu(x, { vOlcu: 'Tutar', vTarih: '1' }).map((b) => b.kural)).toContain(k));

  it.each([
    'Sum(X)', 'Sum(X)/Sum(Y)', "Sum({<Durum*={'Açık'}>} X)", 'Sum(X)+Sum(Tutar)', 'Count(distinct MusteriNo)', 'Sum(RangeSum(A,B))',
    'Sum({<Yil={$(=Max(Yil))}>} X)', 'Sum({<Tarih={">=$(=Min(Tarih))"}>} X)', 'Sum({<Musteri=P(MusteriNo)>} X)'.replace('Musteri=', 'MusteriNo='),
    'Sum({<Yil={$(vYil)}>} X)', "If(Sum(X)>10,'Yeşil',If(Sum(X)>5,'Sarı','Kırmızı'))", 'Max(Sum(total X))', "Num(Sum(X),'#.##0')",
    'Sum({<Durum={"*"}>} X)', 'Year(Max(Tarih))', 'If(GetSelectedCount(Yil)=1, Sum(X))',
  ])('temiz: %s', (x) => expect(olcu(x, { vYil: '2026' }).map((b) => `${b.kural} ${b.parca}`)).toEqual([]));

  it('önem duruma göre değişir', () => {
    const o = (x: string, k: string) => olcu(x).find((b) => b.kural === k)?.onem;
    expect(o("Sum(If(Left(Hesap,2)='12', X))", 'B3')).toBe('kritik');
    expect(o('Sum(A*B)', 'D1')).toBe('bilgi');
    expect(o('Sum({<Aciklama={"*iptal*"}>} X)', 'E8')).toBe('uyari');
    expect(o('Sum({<Durum={"*iptal*"}>} X)', 'E8')).toBe('bilgi');
    expect(o('NumSum(Sum(A))', 'H6')).toBe('uyari');
    expect(o("ApplyMap('m',Kod)", 'H6')).toBe('kritik');
  });
});

describe('ifadeye özel öneriler', () => {
  it.each([
    ["Sum(If(Durum='Açık' and Yas>=18, SiparisTutari))", 'A1', `Sum({<Durum*={'Açık'}, Yas*={">=18"}>} SiparisTutari)`],
    ["Sum(If(Durum='Açık', X, 0))", 'A1', "Sum({<Durum*={'Açık'}>} X)"],
    ["Sum(If(Durum='Açık', X, -X))", 'A1', undefined],
    ["Sum(If(Durum='Açık' or Tip='K', X))", 'A1', undefined],
    ["Sum(If(Durum='Açık', 1))", 'A1', undefined],
    ["Sum(If(WildMatch(Durum,'*Kredi*'), X))", 'A3', '{<Durum*={"*Kredi*"}>}'],
    ['Sum(Aggr(Sum(X), Sube))', 'C4', 'Sum(X)'],
    ['Avg(Aggr(Sum(Tutar), SiparisNo))', 'C5', 'Sum(Tutar)/Count(distinct SiparisNo)'],
    ['Sum(X)/Aggr(NODISTINCT Sum(X), Bolge)', 'C6', 'Sum(TOTAL <Bolge> X)'],
    ['Sum(A-B)', 'D6', 'Sum(RangeSum(A, -B))'],
    ["Sum({<Urun={'*Kredi*'}>} X)", 'E2', '{<Urun={"*Kredi*"}>}'],
    ["Pick(Match(Kod,'A','B'), 1, 2)", 'A8', "Pick(1+Match(Kod,'A','B'), 0, 1, 2)"],
    ['Sum(tutar)', 'H1', 'Tutar'],
  ])('%s → %s', (x, k, y) => expect(oneri(x, k)).toBe(y));
  it('iç içe olmayan Aggr farklı toplamsa C4 çıkmaz', () => expect(olcu('Max(Aggr(Sum(X), Sube))').map((b) => b.kural)).not.toContain('C4'));
});

describe('boyut kuralları', () => {
  it.each([
    ['A4', "If(Yas<25,'Genç',If(Yas<40,'Orta','İleri'))"], ['A5', "Pick(Match(Kod,'A','B'),'Aktif','Beklemede')"], ['B1', "Ad & ' ' & Soyad"],
    ['B3', "SubField(Hesap,'-',2)"], ['B4', "ExtractRegEx(Aciklama,'[0-9]+')"], ['C1', 'Aggr(Rank(Sum(X)), Sube)'], ['D2', 'MonthName(Tarih)'], ['D3', "Date(Tarih,'MM.YYYY')"],
  ])('%s: %s', (k, x) => expect(boyut(x).map((b) => b.kural)).toContain(k));
  it('gün içeren tarih biçimi D3 değil', () => expect(boyut("Date(Tarih,'DD.MM.YYYY')").map((b) => b.kural)).toEqual([]));
});

describe('nesne ve model', () => {
  it('A7: KPI satırına göre hesap; ada tablo D8 sayılmaz', () => {
    const k = kurallar(nesne('n', { boyutlar: [{ alanlar: ['KpiAdi'] }], olcu: "Pick(Match(KpiAdi,'Ciro','Adet'), Sum(Tutar), Count(No))" }));
    expect(k).toContain('A7');
    expect(k).not.toContain('A6');
    expect(k).not.toContain('D8');
  });
  it('D8: üst seviyedeki ölçü detay boyutunda', () => {
    const b = bul(nesne('n', { boyutlar: [{ alanlar: ['Urun'] }], olcu: 'Sum(SiparisTutari)' }));
    expect(b.map((x) => x.kural)).toEqual(expect.arrayContaining(['D7', 'D8']));
    expect(kurallar(nesne('n', { boyutlar: [{ alanlar: ['Urun'] }], olcu: 'Sum(DetayTutari)' }))).toEqual([]);
    expect(kurallar(nesne('n', { boyutlar: [{ alanlar: ['Ulke'] }], olcu: 'Sum(SiparisTutari)' }))).toEqual([]);
  });
  it('D8: bağlantısız boyut', () => expect(kurallar(nesne('n', { boyutlar: [{ alanlar: ['KpiAdi'] }], olcu: 'Sum(X)' }))).toContain('D8'));
  it('D7: büyük tablodan boyut', () => {
    expect(kurallar(nesne('n', { boyutlar: [{ alanlar: ['Sube'] }], olcu: 'Sum(Tutar)' }))).toEqual(['D7']);
    expect(kurallar(nesne('n', { boyutlar: [{ alanlar: ['Sube'] }], olcu: 'Sum(TOTAL Tutar)' }))).toEqual([]);
    // aynı tablodan iki ölçü: çözüm tek, bulgu tek
    expect(bul(nesne('n', { boyutlar: [{ alanlar: ['Sube'] }], olculer: [['a', 'Sum(Tutar)'], ['b', 'Sum(Adet)']] })).filter((b) => b.kural === 'D7')).toHaveLength(1);
  });
  it('F1, F2', () => {
    expect(kurallar(nesne('n', { tip: 'table', boyutlar: [{ alanlar: ['Ay'] }], olcu: 'Sum(X)-Above(Sum(X))' }))).toContain('F1');
    expect(kurallar(nesne('n', { tip: 'linechart', boyutlar: [{ alanlar: ['Ay'] }], olcu: 'Sum(X)-Above(Sum(X))' }))).toEqual([]);
    expect(kurallar(nesne('n', { tip: 'table', boyutlar: [{ alanlar: ['Ay'] }], olcu: 'First(Sum(X))' }))).toContain('F2');
    expect(kurallar(nesne('n', { tip: 'pivot-table', boyutlar: [{ alanlar: ['Ay'] }], olcu: 'First(Sum(X))' }))).toEqual([]);
  });
  it('H2: boyut alanı serbest', () => expect(kurallar(nesne('n', { boyutlar: [{ alanlar: ['Durum'] }], olcu: "If(Durum='x', Sum(X))" }))).toEqual([]));
  it('H3 ve H4', () => {
    const v = { vSatis: '=Sum(X)', v2: 'X', v1: 'Sum($(v2))' };
    const b = { boyutlar: [{ alanlar: ['Sube'] }] };
    expect(bul(nesne('n', { ...b, olcu: '$(vSatis)' }), v).find((x) => x.kural === 'H3')?.onem).toBe('kritik');
    expect(bul(nesne('n', { ...b, olcu: 'Sum(X)/$(vSatis)' }), v).find((x) => x.kural === 'H3')?.onem).toBe('uyari');
    expect(kurallar(nesne('n', { olcu: '$(vSatis)' }), v)).not.toContain('H3');
    expect(kurallar(nesne('n', { olcu: '$(v1)' }), v)).toContain('H4');
  });
  it('I1 ve I2', () => {
    expect(kurallar(nesne('n', { tip: 'table', kolon: 12, olcu: 'Sum(X)' }))).toEqual(['I1']);
    expect(kurallar(nesne('n', { tip: 'table', kolon: 12, hesaplamaKosulu: true, olcu: 'Sum(X)' }))).toEqual([]);
    expect(kurallar(nesne('n', { olcu: "Sum(If(Durum='a', X))" }))).toEqual(['A1', 'I1']);
    const k = bul(nesne('n', { hesaplamaKosulu: true, yer: 'Hesaplama koşulu', olcu: 'Count(distinct MusteriNo)<1000' }));
    expect(k.map((x) => [x.kural, x.oneri])).toEqual([['I2', 'GetPossibleCount(MusteriNo)']]);
  });
  it('model yoksa modele bağlı kurallar atlanır', () => {
    const s = denetle({ ...ic([nesne('n', { boyutlar: [{ alanlar: ['Urun'] }], olcu: 'Sum(SiparisTutari*Yok)' })]), model: undefined });
    expect(s.bulgular.map((b) => [b.kural, b.onem])).toEqual([['D1', 'bilgi']]);
  });
});

describe('nesneler arası', () => {
  const n = (id: string, x: string, e = 'Oran') => nesne(id, { olculer: [[e, x]] });
  it('G1 yazım farkı, G2 birebir', () => {
    expect(kurallar([n('a', 'Sum(X)'), n('b', 'sum( X )')])).toEqual(['G1']);
    const u = ['a', 'b', 'c'].map((i) => n(i, 'Sum(X)/Sum(Y)'));
    expect(kurallar(u)).toEqual(['G2']);
    expect(kurallar(['a', 'b', 'c'].map((i) => n(i, 'Sum(X)')))).toEqual([]);
  });
  it('G3 kalıp', () => expect(kurallar([n('a', "Sum({<Durum={'Açık'}>} X)", 'a'), n('b', "Sum({<Durum={'Kapalı'}>} X)", 'b')])).toEqual(['G3']));
  it('G4 aynı başlık', () => expect(kurallar([n('a', 'Sum(X)/Sum(Y)'), n('b', 'Sum(X)/Sum(A)', 'ORAN')])).toEqual(['G4']));
  it('C3 aynı Aggr', () => {
    const l = ['a', 'b', 'c'].map((i) => n(i, `Max(Aggr(Sum(X), Sube))+${i.charCodeAt(0)}`, i));
    expect(kurallar(l)).toEqual(['C3']);
    expect(denetle(ic(l)).modelIsleri[0].nesneler).toHaveLength(3);
  });
});

describe('çıktı', () => {
  it('parçanın ekrandaki yeri ve geldiği değişken', () => {
    const s = denetle(ic([nesne('n', { olcu: "$(=Max(Yil)) + Sum(Y) + $(vS)" })], { vS: "Sum(If(Durum='a', X))" }));
    const b = s.bulgular.find((x) => x.kural === 'A1')!;
    expect(b.degisken).toBe('vS');
    expect(s.ifadeler[0].acik!.slice(b.bas, b.son)).toBe(b.parca);
  });
  it('$(=...) içindeki bulgu da yerini gösterir', () => {
    const s = denetle(ic([nesne('n', { olcu: "Sum({<Yil={$(=Max(If(Durum='a',Yil)))}>} X)" })]));
    const b = s.bulgular.find((x) => x.kural === 'A1')!;
    expect(s.ifadeler[0].metin.slice(b.bas, b.son)).toBe("If(Durum='a',Yil)");
  });
  it('ayar: kapatma, önem ve limit', () => {
    const x = nesne('n', { olcu: "Sum({<Durum={'a'}, Tip={'b'}>} X)" });
    expect(bul(x)).toEqual([]);
    const a = { ...VARSAYILAN_AYAR, onem: { E7: 'kritik' as const }, limit: { ...VARSAYILAN_AYAR.limit, sabitAlan: 2 } };
    expect(bul(x, {}, a).map((b) => [b.kural, b.onem])).toEqual([['E7', 'kritik']]);
    expect(bul(x, {}, { ...a, kapali: ['E7'] })).toEqual([]);
  });
  it('aynı model işi nesneler arasında birleşir', () => {
    const l = ['a', 'b'].map((i) => nesne(i, { olculer: [[i, `Sum(If(Kapanis>Hedef,${i === 'a' ? 'X' : 'Y'}))`]] }));
    const m = denetle(ic(l)).modelIsleri;
    expect(m).toHaveLength(1);
    expect(m[0]).toMatchObject({ tur: 'Bayrak', script: 'If(Kapanis>Hedef, 1, 0) as [Yeni_Bayrak]', nesneler: ['a', 'b'] });
  });
  it('çözülemeyen ifade bulgu değil, sayaçtır; Engine doğrularsa H1', () => {
    const x = ic([nesne('n', { olcu: 'Sum(X' })]);
    expect(denetle(x)).toMatchObject({ bulgular: [], cozulemeyen: 1 });
    expect(denetle({ ...x, sozdizimi: { 'Sum(X': 'Error in expression' } })).toMatchObject({ cozulemeyen: 0, bulgular: [{ kural: 'H1' }] });
  });
});

describe('sayfada olmayan öğeler', () => {
  const app = (): AppIcerik => ({
    ...ic([{ ...nesne('n', { olcu: 'Sum(Tutar)*$(vKat)' }), ifadeler: [{ yer: 'Ölçü', etiket: 'Ciro', metin: 'Sum(Tutar)*$(vKat)', kutuphane: 'Ciro' }] }], { vKat: '2', vBos: 'metin', vHesap: "=Sum(If(Durum='Açık',Tutar))" }),
    anaOlculer: [{ id: 'm1', ad: 'Ciro', ifade: 'Sum(Tutar)*$(vKat)' }, { id: 'm2', ad: 'Eski', ifade: "Sum(If(Durum='Açık',Tutar))" }],
    anaBoyutlar: [{ id: 'd1', ad: 'Bölge', alanlar: ['Bolge'] }],
    yerImleri: [{ id: 'b1', ad: 'Açıklar', durum: 'genel', secimler: [{ alan: 'Durum', sayi: 1 }, { alan: 'YokAlan', sayi: 2 }, { alan: 'Tarih.autoCalendar.Ay', sayi: 1 }] }],
  });
  const s = denetle(app());
  const o = (id: string) => s.nesneler.find((x) => x.id === id)!;
  it('bulgusu olmasa da hepsi listelenir, kullanıldığı yer yazar', () => {
    expect(s.nesneler.filter((x) => x.grup).map((x) => x.id).sort()).toEqual(['boyut:d1', 'degisken:vBos', 'degisken:vHesap', 'degisken:vKat', 'olcu:m1', 'olcu:m2', 'yerimi:b1']);
    expect(o('olcu:m1')).toMatchObject({ grup: 'anaOlcu', tanim: 'Sum(Tutar)*$(vKat)', kullanan: ['n'] });
    expect(o('degisken:vKat').kullanan!.sort()).toEqual(['n', 'olcu:m1']);
    expect(o('degisken:vBos').kullanan).toEqual([]);
  });
  it('kullanılmayan ana ölçü ve = ile başlayan değişken denetlenir; yer iminde olmayan alan bulunur', () => {
    const k = (id: string) => s.bulgular.filter((b) => b.nesneId === id).map((b) => b.kural);
    expect(k('olcu:m2')).toContain('A1');
    expect(k('degisken:vHesap')).toContain('A1');
    expect(s.bulgular.filter((b) => b.nesneId === 'yerimi:b1').map((b) => [b.kural, b.parca])).toEqual([['H1', 'YokAlan']]);
  });
  it('sayfadaki nesnenin boyutu modelde yoksa', () => expect(kurallar(nesne('n', { boyutlar: [{ alanlar: ['Yok'] }], olcu: 'Count(No)' }))).toContain('H1'));
});
