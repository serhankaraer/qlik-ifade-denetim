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
const bul = (n: HamNesne | HamNesne[], v?: Record<string, string>, ayar?: DenetimAyari) => denetle(ic([n].flat(), v), ayar).bulgular.filter((b) => b.kural !== 'I8'); // örnek nesnelerin koşulu yok; I8'in kendi testi var
const kurallar = (n: HamNesne | HamNesne[], v?: Record<string, string>) => [...new Set(bul(n, v).map((b) => b.kural))].sort();
const olcu = (x: string, v?: Record<string, string>) => bul(nesne('n', { olcu: x }), v);
const boyut = (x: string) => bul(nesne('n', { boyutlar: [{ alanlar: [`=${x}`] }], ifadeler: [{ yer: 'Boyut', metin: `=${x}` }] }));
const oneri = (x: string, kural: string, v?: Record<string, string>) => olcu(x, v).find((b) => b.kural === kural)?.oneri;

it('katalogda 117 kural var', () => expect(KURALLAR.length).toBe(117));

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
  it('A7: KPI satırına göre hesaplama; ada tablo D8 sayılmaz', () => {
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
  it('I8: koşulu olmayan her nesne; I1 yazılan nesnede çıkmaz, ağır hesaplamada Kritik', () => {
    const k = (o: Parameters<typeof nesne>[1], ayar?: DenetimAyari) => denetle(ic([nesne('n', o)]), ayar).bulgular.filter((b) => ['I1', 'I7', 'I8'].includes(b.kural)).map((b) => [b.kural, b.onem]);
    expect(k({ olcu: 'Sum(X)' })).toEqual([['I8', 'uyari']]);
    expect(k({ tip: 'kpi', olcu: 'Max(Aggr(Sum(X), Sube))' })).toEqual([['I8', 'kritik']]);
    expect(k({ olcu: 'Count(distinct Ad&Soyad)' })).toEqual([['I8', 'kritik']]);
    expect(k({ tip: 'table', kolon: 12, olcu: 'Sum(X)' })).toEqual([['I1', 'uyari']]);
    expect(k({ tip: 'table', kolon: 12, olcu: 'Max(Aggr(Sum(X), Sube))' })).toEqual([['I1', 'kritik']]);
    expect(k({ olcu: "Sum(If(Durum='a', X))" })).toEqual([['I1', 'kritik']]);
    for (const o of [{ olcu: 'Sum(X)', hesaplamaKosulu: true }, { olcu: "'metin'" }, { olcu: 'Sum(X)', hiperkup: false }]) expect(k(o)).toEqual([]);
    const b = denetle(ic([nesne('n', { boyutlar: [{ alanlar: ['Sube'] }], olcu: 'Sum(X)' })])).bulgular.find((x) => x.kural === 'I8')!;
    expect([b.oneriler, b.oneriYok?.includes('Sube')]).toEqual([undefined, false]);
  });
  it('model yoksa modele bağlı kurallar atlanır', () => {
    const s = denetle({ ...ic([nesne('n', { boyutlar: [{ alanlar: ['Urun'] }], olcu: 'Sum(SiparisTutari*Yok)' })]), model: undefined });
    expect(s.bulgular.map((b) => [b.kural, b.onem])).toEqual([['D1', 'bilgi'], ['I8', 'uyari']]);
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
  describe('G1, G2: tekrar', () => {
    const A = "Sum({<Durum={'Açık'}, Tip={'K','T'}>} X)";
    const g = (x: string[], ek: Partial<AppIcerik> = {}) => denetle({ ...ic(x.map((y, i) => n(`n${i}`, y, `o${i}`))), ...ek }).bulgular.filter((b) => /^G[12]$/.test(b.kural)).map((b) => [b.nesneId, b.kural, b.onem, b.oneri]);
    it('hep aynı: Bilgi; biri farklı yazılmış: Uyarı ve yaygın yazım önerilir', () => {
      expect(g([A, A, A])).toEqual(['n0', 'n1', 'n2'].map((i) => [i, 'G2', 'bilgi', undefined]));
      expect(g([A, A, "Sum({$<Tip={T,K}, Durum={Açık}>} X)"])).toEqual([['n0', 'G1', 'uyari', undefined], ['n1', 'G1', 'uyari', undefined], ['n2', 'G1', 'uyari', A]]);
      expect(g(['Sum(X)', 'Sum(X)', 'sum( X )']).map((x) => x[2])).toEqual(['bilgi', 'bilgi', 'bilgi']);
      expect(g([A, "Sum({<Durum={'Açık'}, Tip={'K'}>} X)"])).toEqual([]);
      expect(g([A, "Sum({<Durum-={'Açık'}, Tip={'K','T'}>} X)"])).toEqual([]);
    });
    it('modele mi, master measure mı', () => {
      const acik = (x: string, ek: Partial<AppIcerik> = {}) => denetle({ ...ic(['a', 'b', 'c'].map((i) => n(i, x, i))), ...ek }).bulgular.find((b) => b.kural === 'G2')!.aciklama;
      expect(acik(A)).toContain('Modele taşınacak parçası yok, doğrudan master measure yap');
      expect(acik('Sum(If(Kapanis>Hedef, X))')).toContain('Önce A2 bulgusundaki parçayı modele taşı, kalan toplamı master measure yap');
      expect(acik("Sum({1<Durum={'Açık'}>} X)", { model: { ...MODEL, sectionAccess: false } })).toContain('özet tabloya da taşınabilir');
      expect(acik(A, { anaOlculer: [{ id: 'm', ad: 'Açık tutar', ifade: "Sum({<Tip={'T','K'},Durum={'Açık'}>} X)" }] })).toContain('"Açık tutar" adıyla master measure olarak zaten var');
    });
    it('master measure ya da tek değişkenden gelenler tekrar değildir', () => {
      const kut = ['a', 'b', 'c'].map((i) => ({ ...nesne(i, {}), ifadeler: [{ yer: 'Ölçü' as Yer, etiket: 'M', metin: A, kutuphane: 'M' }] }));
      expect(kurallar(kut)).toEqual([]);
      expect(kurallar(['a', 'b', 'c'].map((i) => n(i, '$(v)', i)), { v: A })).toEqual([]);
      // biri elle yazılmışsa yalnız o
      expect(denetle({ ...ic([...kut, n('d', A, 'd')]), anaOlculer: [{ id: 'm', ad: 'M', ifade: A }] }).bulgular.filter((b) => b.kural !== 'I8').map((b) => [b.kural, b.nesneId])).toEqual([['G2', 'd']]);
    });
  });
  it('G3 kalıp', () => expect(kurallar([n('a', "Sum({<Durum={'Açık'}>} X)", 'a'), n('b', "Sum({<Durum={'Kapalı'}>} X)", 'b')])).toEqual(['G3']));
  it('G4 aynı başlık', () => expect(kurallar([n('a', 'Sum(X)/Sum(Y)'), n('b', 'Sum(X)/Sum(A)', 'ORAN')])).toEqual(['G4']));
  it('C3: ortak Aggr değişkene alınır; farklı yazılmışsa iki nesne yeter', () => {
    const c3 = (...x: string[]) => denetle(ic(x.map((y, k) => n('n' + k, y, 't' + k)))).bulgular.filter((b) => b.kural === 'C3');
    const l = c3('Max(Aggr(Sum(X), Sube))', 'Min(Aggr( Sum(X), Sube )) / 2');
    expect(l).toHaveLength(2);
    expect(l[1].aciklama).toContain('2 farklı yazımı var');
    expect(l[1].oneriler![0].parcalar.map((p) => p.metin)).toEqual(['Aggr(Sum(X), Sube)', 'Min($(vOrtakAggr)) / 2']);
    // aynı yazılmış iki nesne ve bütünü aynı olan ifadeler (G1) bulgu değil
    expect(c3('Max(Aggr(Sum(X), Sube))', 'Min(Aggr(Sum(X), Sube)) / 2')).toEqual([]);
    expect(c3('Max(Aggr(Sum(X), Sube))', 'Max(Aggr( Sum(X), Sube ))')).toEqual([]);
  });
  it('C3 aynı Aggr', () => {
    const l = ['a', 'b', 'c'].map((i) => n(i, `Max(Aggr(Sum(X), Sube))+${i.charCodeAt(0)}`, i));
    expect(kurallar(l)).toEqual(['C3']);
    // seçimle değişen toplam script'e taşınamaz; {1} ile yazılmışsa ve section access yoksa taşınır
    expect(denetle(ic(l)).modelIsleri).toEqual([]);
    const m = ['a', 'b', 'c'].map((i) => n(i, `Max({1} Aggr(Sum({1} X), Sube))+${i.charCodeAt(0)}`, i));
    expect(denetle(ic(m, {}, { ...MODEL, sectionAccess: false })).modelIsleri.find((x) => x.kural.includes('C3'))!.nesneler).toHaveLength(3);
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
  it('çözülemeyen ifade ayrı önemdedir; Engine hata bildirdiyse H1', () => {
    const x = ic([nesne('n', { olcu: 'Sum(X' })]);
    expect(denetle(x)).toMatchObject({ bulgular: [{ kural: 'X1', onem: 'cozulemedi' }], cozulemeyen: 1 });
    expect(denetle({ ...x, sozdizimi: { 'Sum(X': 'Error in expression' } })).toMatchObject({ cozulemeyen: 0, bulgular: [{ kural: 'H1' }] });
  });
});

describe('sayfada olmayan öğeler', () => {
  const app = (): AppIcerik => ({
    ...ic([{ ...nesne('n', { olcu: 'Sum(Tutar)*$(vKat)' }), ifadeler: [{ yer: 'Ölçü', etiket: 'Ciro', metin: 'Sum(Tutar)*$(vKat)', kutuphane: 'Ciro' }] }], { vKat: '2', vBos: 'metin', vHesap: "=Sum(If(Durum='Açık',Tutar))" }),
    anaOlculer: [{ id: 'm1', ad: 'Ciro', ifade: 'Sum(Tutar)*$(vKat)' }, { id: 'm2', ad: 'Eski', ifade: "Sum(If(Durum='Açık',Tutar))" }],
    anaBoyutlar: [{ id: 'd1', ad: 'Bölge', alanlar: ['Bolge'] }],
    yerImleri: [{ id: 'b1', ad: 'Açıklar', secimler: [{ alan: 'Durum', sayi: 1 }, { alan: 'YokAlan', sayi: 2 }, { alan: 'Tarih.autoCalendar.Ay', sayi: 1 }] }],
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

describe('seçime bağlı ifade modele taşınmaz', () => {
  const V = { vBas: '=Min(Tarih)', vSabit: '100' };
  const son = (x: string, sectionAccess?: boolean, yer: Yer = 'Ölçü') => {
    const n = yer === 'Boyut' ? nesne('n', { boyutlar: [{ alanlar: [`=${x}`] }], ifadeler: [{ yer, metin: `=${x}` }] }) : nesne('n', { olcu: x, boyutlar: [{ alanlar: ['Sube'] }] });
    return denetle(ic([n], V, { ...MODEL, sectionAccess }));
  };
  it.each<[string, string, Yer]>([
    ['A1', 'Sum(If(Tarih>=$(=Min(Tarih)), X))', 'Ölçü'], ['A1', 'Sum(If(Tarih>=vBas, X))', 'Ölçü'], ['A1', 'Sum(If(Tarih>=$(vBas), X))', 'Ölçü'], ['A1', 'Sum(If(Sube=GetFieldSelections(Sube), X))', 'Ölçü'],
    ['B1', "Bolge & ' ' & GetFieldSelections(Yil)", 'Boyut'], ['C1', 'Aggr(Rank(Sum(X)), Sube)', 'Boyut'], ['C2', 'Sum(Aggr(Max(Aggr(Sum(X),Sube,Ay)),Sube))', 'Ölçü'],
  ])('%s: %s', (k, x, yer) => {
    const r = son(x, false, yer);
    expect(r.bulgular.find((b) => b.kural === k)).toMatchObject({ tasinmaz: 'secim' });
    expect(r.modelIsleri).toEqual([]);
  });
  it('sabit değişken ve seçimden bağımsız parça taşınır; set analysis içindeki $(=…) çarpımı etkilemez', () => {
    expect(son('Sum(If(Tarih>=$(vSabit) or X=1, X))').modelIsleri).toHaveLength(1);
    expect(son('Sum({<Yil={$(=Max(Yil))}>} A*B)').modelIsleri).toHaveLength(1);
  });
  it('E9: {1<sabit>} yalnız section access olmadığı biliniyorsa', () => {
    const k = (x: string, sa?: boolean) => son(x, sa).bulgular.map((b) => b.kural);
    expect(k("Sum({1<Durum={'Açık'}>} X)", false)).toContain('E9');
    expect(son("Sum({1<Durum={'Açık'}>} X)", false).modelIsleri[0]).toMatchObject({ tur: 'Özet tablo', kural: ['E9'] });
    for (const sa of [true, undefined]) expect(k("Sum({1<Durum={'Açık'}>} X)", sa)).not.toContain('E9');
    for (const x of ["Sum({<Durum={'Açık'}>} X)", 'Sum({1<Yil={$(=Max(Yil))}>} X)', 'Sum({1<Sube=P(Sube)>} X)', 'Sum({1<Sube={"=Sum(X)>1"}>} X)', 'Sum({1<Yil={$(vBas)}>} X)', 'Sum({1+$} X)', 'Sum({1<Sube=>} If(Tarih>vBas,X))']) expect(k(x, false)).not.toContain('E9');
  });
  it('bağımsız ama section access var: neden yetki', () => expect(son('Aggr(Rank(Sum({1} X)), Sube)', true, 'Boyut').bulgular.find((b) => b.kural === 'C1')).toMatchObject({ tasinmaz: 'yetki' }));
});

describe('J: model alanları', () => {
  const M: Model = {
    tablolar: [{ ad: 'F', satir: 1e6 }, { ad: 'D', satir: 5e4 }],
    alanlar: [
      { ad: 'Anahtar', tablolar: ['F', 'D'], farkli: 50_000, sayisal: false, bayt: 4e6 }, { ad: 'Zaman', tablolar: ['F'], farkli: 900_000, bayt: 7e6 }, { ad: 'Oran', tablolar: ['F'], farkli: 300_000 },
      { ad: 'Hesap', tablolar: ['D'], farkli: 40_000 }, { ad: 'Tutar', tablolar: ['F'], farkli: 9000 }, { ad: 'Az', tablolar: ['D'], farkli: 5 },
    ],
  };
  const calis = (olculer: string[], ek: Partial<AppIcerik> = {}, boyutlar: string[] = []) =>
    denetle({ ...ic([nesne('n', { olculer: olculer.map((x, i) => [`o${i}`, x]), boyutlar: boyutlar.map((a) => ({ alanlar: [a] })), ifadeler: boyutlar.filter((a) => a.startsWith('=')).map((metin) => ({ yer: 'Boyut' as Yer, metin })) })], {}, M), gecenAlanlar: [], ...ek });
  const j = (s: ReturnType<typeof denetle>, k: string) => s.bulgular.filter((b) => b.kural === k).map((b) => b.nesneId.slice(5));
  const j1 = (...x: string[]) => {
    const s = calis(x);
    return j(s, 'J1').map((a) => [a, s.modelIsleri.find((m) => m.kural.includes('J1') && m.alanlar[0] === a)!.script]);
  };

  it('J1: her yerde aynı kabalaştırma', () => {
    expect(j1('Count(distinct Floor(Zaman))', 'Max(Date(Floor(Zaman)))')).toEqual([['Zaman', 'Date(Floor(Zaman)) as Zaman']]);
    expect(j1('Count(distinct Floor(Zaman))', 'Floor(Max(Zaman))', 'Count(distinct Year(Zaman))')).toEqual([['Zaman', 'Date(Floor(Zaman)) as Zaman']]);
    expect(j1('Sum(Round(Oran,0.01))', 'Avg(round( Oran, 0.01 ))')).toEqual([['Oran', 'Round(Oran, 0.01) as Oran']]);
    expect(j1("Count(distinct SubField(Hesap,'-',1))", "MaxString(SubField(Hesap,'-',2))")).toEqual([['Hesap', "SubField(Hesap, '-', 1) as [Hesap_1],\nSubField(Hesap, '-', 2) as [Hesap_2]"]]);
    expect(j1("Count(distinct SubField(Hesap,'-',1))")).toEqual([['Hesap', "SubField(Hesap, '-', 1) as [Hesap_Yeni]"]]);
  });
  it.each<[string, string[]]>([
    ['toplamın yuvarlanması kanıt değil', ['Round(Sum(Oran),0.01)']], ['sayı biçimi kanıt değil', ["Num(Sum(Oran),'0,00')"]], ['bir yerde ham', ['Sum(Round(Oran,0.01))', 'Sum(Oran)']],
    ['farklı yuvarlama', ['Sum(Round(Oran,0.01))', 'Sum(Round(Oran,0.1))']], ['set analysis ham değeri kullanır', ['Count(distinct Floor(Zaman))', 'Sum({<Zaman={5}>} Tutar)']],
    ['saat kullanılıyor', ['Count(distinct Floor(Zaman))', 'Count(distinct Hour(Zaman))']], ['farkın yuvarlanması', ['Sum(Floor(Zaman-Oran))']], ['az farklı değer', ['Count(distinct Upper(Az))']],
    ['yuvarlama birimi seçime bağlı', ['Sum(Round(Oran,$(=Max(Az))))']],
  ])('J1 çıkmaz: %s', (_, x) => expect(j1(...x)).toEqual([]));
  it('J1 çıkmaz: boyut, liste kutusu, yer imi ya da çözülemeyen ifade alanı ham kullanıyor', () => {
    const x = ['Count(distinct Floor(Zaman))'];
    expect(j(calis(x), 'J1')).toEqual(['Zaman']);
    expect(j(calis(x, {}, ['Zaman']), 'J1')).toEqual([]);
    expect(j(calis(x, { gecenAlanlar: ['Zaman'] }), 'J1')).toEqual([]);
    expect(j(calis(x, { yerImleri: [{ id: 'b', ad: 'b', secimler: [{ alan: 'Zaman' }] }] }), 'J1')).toEqual([]);
    expect(j(calis([...x, 'Sum(Zaman']), 'J1')).toEqual([]);
  });
  it('J2: hiçbir yerde geçmeyen alan; anahtar listeye girmez', () => {
    expect(j(calis(['Sum(Tutar)']), 'J2')).toEqual(['Zaman', 'Oran', 'Hesap', 'Az']);
    const not = (disSayfa?: number) => calis(['Sum(Tutar)'], { disSayfa }).bulgular.find((b) => b.kural === 'J2')!.aciklama;
    expect([not(), not(3)].map((x) => /3 kişisel ya da topluluk sayfası denetlenmez/.test(x))).toEqual([false, true]);
    const ek: Partial<AppIcerik> = { gecenAlanlar: ['Zaman'], degiskenler: [{ ad: 'v', tanim: 'Oran' }], yerImleri: [{ id: 'b', ad: 'b', secimler: [{ alan: 'Hesap' }] }], anaBoyutlar: [{ id: 'd', ad: 'd', alanlar: ['[Az]'] }] };
    expect(j(calis(['Sum(Tutar)'], ek), 'J2')).toEqual([]);
    expect(j(calis(['Sum({<Zaman={1}>} [Oran])', 'Sum(Hesap'], {}, ["=Az & 'x'"]), 'J2')).toEqual(['Tutar']);
  });
  it('okunamayan nesne varsa ya da eski kayıtta J çalışmaz', () => {
    expect(calis(['Sum(Tutar)'], { okunamayan: { sayi: 1, ilk: 'x' } }).nesneler.filter((n) => n.grup === 'alan')).toEqual([]);
    expect(calis(['Sum(Tutar)'], { gecenAlanlar: undefined }).nesneler.filter((n) => n.grup === 'alan')).toEqual([]);
  });
  it('J3: metin anahtar; değeri ekranda gösteriliyorsa çıkmaz', () => {
    const s = calis(['Count(distinct Anahtar)', 'Count(distinct If(Tutar>5, Anahtar))', 'Avg(Aggr(Sum(Tutar),Anahtar))']);
    expect(j(s, 'J3')).toEqual(['Anahtar']);
    expect(s.nesneler.find((n) => n.id === 'alan:Anahtar')).toMatchObject({ grup: 'alan', alan: { tablolar: ['F', 'D'], bayt: 4e6 } });
    expect(j(calis(['Sum(Tutar)'], {}, ['Anahtar']), 'J3')).toEqual([]);
    expect(j(calis(['Sum({<Anahtar={5}>} Tutar)']), 'J3')).toEqual([]);
    expect(j(calis(['MaxString(Anahtar)']), 'J3')).toEqual([]);
  });
  it('I1: boyutunda çok farklı değer olan tablo', () => {
    const t = (tip: string, kosul = false) => denetle({ ...ic([nesne('n', { tip, hesaplamaKosulu: kosul, boyutlar: [{ alanlar: ['[Zaman]'] }], olcu: 'Sum(Tutar)' })], {}, M) }).bulgular.map((b) => b.kural);
    expect(t('table')).toEqual(['I1']);
    expect(t('table', true)).toEqual([]);
    expect(t('barchart')).toEqual(['I8']);
  });
});
