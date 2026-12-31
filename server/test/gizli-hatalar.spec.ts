import { baglam, disIslecler, yuzdeBicimi } from '../src/kural/gizli';
import { denetle, VARSAYILAN_AYAR } from '../src/kural/denetle';
import type { AppIcerik, HamIfade, HamNesne, Model, ModelAlani } from '../src/tipler';

const a = (ad: string, farkli: number, tablolar = 'Hareket', ek: Partial<ModelAlani> = {}): ModelAlani => ({ ad, farkli, tablolar: tablolar.split(' '), ...ek });
const N = 2_000_000;
const MODEL: Model = {
  tablolar: [{ ad: 'Hareket', satir: N }, { ad: 'Takvim', satir: 1000 }, { ad: 'Musteri', satir: 12_000 }, { ad: 'Buyuk', satir: 300_000 }],
  alanlar: [
    a('No', N, 'Hareket', { dolu: N }), a('Tutar', 9000), a('Kar', 9000), a('Ciro', 9000), a('Izin', 20, 'Hareket', { dolu: N - 500 }), a('Tip', 4, 'Hareket', { dolu: N }), a('Durum', 4, 'Hareket', { dolu: N - 70 }), a('Kanal', 5),
    a('Seyrek', 50, 'Hareket', { dolu: 40_000 }), a('SubeKodu', 90, 'Hareket', { sayisal: true }), a('KanalKodu', 9, 'Hareket', { sayisal: false }), a('IslemTarihi', 1_900_000, 'Hareket', { tarih: 'zaman' }), a('KayitZamani', 1_900_000, 'Hareket', { tarih: 'zaman' }), a('VadeTarihi', 900, 'Hareket', { tarih: 'tarih' }),
    a('Tarih', 1000, 'Hareket Takvim', { tarih: 'tarih' }), a('Yil', 3, 'Takvim'), a('Ay', 12, 'Takvim'), a('YilAy', 36, 'Takvim'), a('BuYilMi', 2, 'Takvim'), a('TekYil', 3, 'Musteri', { tekSecim: true }),
    a('MusteriNo', 10_000, 'Hareket Musteri'), a('Ad', 9900, 'Musteri'), a('BuyukNo', 300_000, 'Hareket Buyuk'), a('BuyukAd', 200_000, 'Buyuk'), a('Oran', 50, 'Buyuk'),
  ],
};
type O = { boyut?: string[]; tip?: string; ifadeler?: HamIfade[]; model?: Model | null; v?: Record<string, string>; ham?: Partial<HamIfade>; nesne?: Partial<HamNesne> };
const calis = (olcu: string | undefined, o: O = {}) => {
  const n: HamNesne = { id: 'n', tip: o.tip ?? 'barchart', baslik: 'n', hiperkup: true, hesaplamaKosulu: true, kolon: 2, boyutlar: (o.boyut ?? []).map((x) => ({ alanlar: [x] })), ifadeler: [...(olcu ? [{ yer: 'Ölçü' as const, metin: olcu, ...o.ham }] : []), ...(o.ifadeler ?? [])], ...o.nesne };
  const ic: AppIcerik = { nesneler: [n], degiskenler: Object.entries(o.v ?? {}).map(([ad, tanim]) => ({ ad, tanim })), anaOlculer: [], anaBoyutlar: [], yerImleri: [], model: o.model === null ? undefined : (o.model ?? MODEL) };
  return denetle(ic, { ...VARSAYILAN_AYAR });
};
const bul = (k: string, x: string | undefined, o?: O) => calis(x, o).bulgular.find((b) => b.kural === k);
const vFark = { vFark: 'Sum(Tutar)-100' };
const onceki = "Sum({<Yil={$(=Max(Yil)-1)}>} Tutar)";
const temiz = "Sum({<Yil={$(=Max(Yil)-1)}, Tarih=, YilAy=>} Tutar)";

describe('gizli hatalar: bulgu ve öneri', () => {
  it.each<[string, string, string | undefined, O?]>([
    ['A12', "Sum(If(Durum='Açık' or 'Kapalı', Tutar))", "Match(Durum, 'Açık', 'Kapalı')"],
    ['A12', "Sum(If(Durum='Açık' or 'Kapalı' or 'Yeni', Tutar))", "Match(Durum, 'Açık', 'Kapalı', 'Yeni')"],
    ['A12', "If(Durum='Açık' and 'Kapalı', 1)", undefined],
    ['A13', "Sum(If(Match(Durum,'Açık','Kapalı')=1, Tutar))", "Match(Durum,'Açık','Kapalı')>0"],
    ['A13', "Sum(If(1=WildMatch(Durum,'A*','K*'), Tutar))", "WildMatch(Durum,'A*','K*')>0"],
    ['C13', 'If(Rank(Sum(Tutar))<=10, Sum(Tutar))', 'Rank(Sum(Tutar), 4)<=10'],
    ['C13', 'If($(vN)>=Rank(TOTAL Sum(Tutar)), Sum(Tutar))', '5>=Rank(TOTAL Sum(Tutar), 4)', { v: { vN: '5' } }],
    ['D12', 'Sum(distinct Tutar)', 'Sum(Tutar)'],
    ['D13', "Max(Year(Tarih)&'-'&Week(Tarih))", "WeekYear(Tarih)&'-'&Week(Tarih)"],
    ['D13', "Max(Year(Tarih)&'-'&Num(Week(Tarih),'00'))", "WeekYear(Tarih)&'-'&Num(Week(Tarih),'00')"],
    ['D13', 'Max(Year(Tarih)*100+Week(Tarih))', 'WeekYear(Tarih)*100+Week(Tarih)'],
    ['D14', 'FirstSortedValue(Durum,-Tarih)', undefined],
    ['D15', 'Avg(Izin)', undefined],
    ['E13', onceki, '{<Yil={$(=Max(Yil)-1)}, Tarih=, YilAy=>}'],
    ['E13', 'Sum({<YilAy={$(=Max(YilAy)-1)}, Yil=>} Tutar)', '{<YilAy={$(=Max(YilAy)-1)}, Yil=, Tarih=, Ay=>}'],
    ['E14', temiz, undefined, { boyut: ['Yil'] }],
    ['E14', temiz, undefined, { boyut: ['YilAy'] }],
    ['E15', 'Sum({<Yil={$(=Only(Yil))}>} Tutar)', '{<Yil={$(=Max(Yil))}>}'],
    ['E15', "Sum({<Yil={'$(=Yil)'}>} Tutar)", '{<Yil={$(=Max(Yil))}>}'],
    ['E15', 'Sum({<Kanal={$(=Only(Kanal))}>} Tutar)', undefined],
    ['E16', "Sum({<Durum-={'İptal'}>} Tutar)", undefined],
    ['H8', 'Sum(Tutar>=100)', '-Sum(Tutar>=100)'],
    ['H8', "Sum((Durum='Açık')*Tutar)", "Sum({<Durum*={'Açık'}>} Tutar)"],
    ['H9', '1000-$(vFark)', '($(vFark))', { v: vFark }],
    ['H9', '$(vFark)/Sum(Ciro)', '($(vFark))', { v: vFark }],
    ['H9', 'Sum(Kar)/$(vCarpim)', '($(vCarpim))', { v: { vCarpim: 'Sum(Ciro)*2' } }],
    ['H9', '$(vDis)', '($(vFark))', { v: { ...vFark, vDis: 'Sum(Kar)*$(vFark)' } }],
    ['H10', 'RangeSum(10,$(vOran))', "$(=Replace(vOran,',','.'))", { v: { vOran: '0,5' } }],
    ['H10', 'Sum(Tutar)*$(vOran)', "$(=Replace(vOran,',','.'))", { v: { vOran: '0,5' } }],
    ['H11', "$(vD('Açık','Kapalı'))", undefined, { v: { vD: 'Sum({<Durum={$1}>} Tutar)' } }],
    ['I4', 'Count(distinct MusteriNo)', undefined, { boyut: ['Tip'], ham: { toplamTuru: 'Sum' } }],
    ['I4', 'Sum(Kar)/Sum(Ciro)', undefined, { boyut: ['Tip'], ham: { toplamTuru: 'Sum' } }],
    ['I5', 'Sum(Kar)/Sum(Ciro)*100', undefined, { ham: { bicim: '0,0%' } }],
    ['I5', "Num(Sum(Kar)*100/Sum(Ciro),'0%')", undefined],
  ])('%s: %s', (...r) => {
    const [k, x, y, o] = r;
    const b = bul(k, x, o);
    expect(b).toBeDefined();
    expect(b!.oneri).toBe(y);
  });

  it.each<[string, string, O?]>([
    ['A12', 'Sum(If(BuYilMi or 1, Tutar))'], ['A12', "Sum(If(Durum='a' or Durum='b', Tutar))"], ['A12', 'If($(vK) or Yil=1, 1)', { v: { vK: "'1'" } }],
    ['A13', "Sum(If(Match(Durum,'Açık')=1, Tutar))"], ['A13', "Pick(Match(Durum,'a','b'),1,2)"], ['A13', "If(Match(Durum,'a','b')=2,1)"],
    ['C13', 'If(Rank(Sum(Tutar),4)<=10, 1)'], ['C13', 'Rank(Sum(Tutar))'],
    ['D12', 'Count(distinct Tutar)'], ['D12', 'Sum(Tutar)'],
    ['D13', "Max(WeekYear(Tarih)&'-'&Week(Tarih))"], ['D13', "Max(Year(Tarih)&'-'&Week(VadeTarihi))"], ['D13', "Max(Year(Tarih)&'-'&Month(Tarih))"],
    ['D14', 'FirstSortedValue(distinct Durum,-Tarih)'], ['D14', 'FirstSortedValue(Durum,-No)'], ['D14', 'FirstSortedValue(Durum,Tarih+No)'],
    ['D15', 'Avg(Tip)'], ['D15', 'Avg(Tutar)'], ['D15', 'Avg(Izin)', { model: null }],
    ['E13', temiz], ['E13', 'Sum({1<Yil={$(=Max(Yil)-1)}>} Tutar)'], ['E13', 'Sum({<Yil={$(=Max(Yil))}>} Tutar)'], ['E13', onceki, { model: null }], ['E13', 'Sum({<Ay={$(=Max(Ay)-1)}>} Tutar)'], ['E13', 'Sum({<Tip={$(=Max(Tip)-1)}>} Tutar)'],
    ['E14', temiz], ['E14', temiz, { boyut: ['Ay'] }], ['E14', "Sum({<Yil={$(=Max(Yil)-1)}, Tarih=, YilAy=>} TOTAL Tutar)", { boyut: ['Yil'] }],
    ['E15', 'Sum({<TekYil={$(=Only(TekYil))}>} Tutar)'], ['E15', 'Sum({<Yil={$(=Max(Yil))}>} Tutar)'], ['E15', 'If(GetSelectedCount(Yil)=1, Sum({<Yil={$(=Only(Yil))}>} Tutar))'],
    ['E15', 'Sum({<Yil={$(=Only(Yil))}>} Tutar)', { ifadeler: [{ yer: 'Hesaplama koşulu', metin: 'GetPossibleCount([Yil])=1' }] }],
    ['E16', "Sum({<Tip-={'1'}>} Tutar)"], ['E16', "Sum({<Durum={'a'}>} Tutar)"], ['E16', 'Sum({<Durum-=>} Tutar)'],
    ['H8', 'Sum(If(Tutar>=100, Tutar))'], ['H8', 'Sum(fabs(Tutar>=100))'], ['H8', '-Sum(Tutar>=100)'], ['H8', 'Sum(Tutar>=100)*-1'], ['H8', "Sum((Durum='a')*(Tip=1))"], ['H8', 'Sum(-(Tutar>=100))'], ['H8', 'Sum(Kar)-Sum(Tutar>=100)'],
    ['H9', '1000-($(vFark))', { v: vFark }], ['H9', '1000+$(vFark)', { v: vFark }], ['H9', '1000-$(vFark)', { v: { vFark: '(Sum(Tutar)-100)' } }], ['H9', 'Sum(Kar)*$(vC)', { v: { vC: 'Sum(Ciro)*2' } }], ['H9', '1-$(vE)', { v: { vE: '-5' } }], ['H9', "Dual('a-$(vFark)',1)", { v: vFark }],
    ['H10', 'Sum(Tutar)*$(vOran)', { v: { vOran: '0.5' } }], ['H10', "Dual('$(vOran)',1)", { v: { vOran: '0,5' } }], ['H10', 'Sum({<Tip={$(vL)}>} Tutar)', { v: { vL: '1,2' } }], ['H10', 'Sum(If(Match(Tip,$(vL)),Tutar))', { v: { vL: '1,2' } }], ['H10', "Sum(Tutar)*$(=Replace(vOran,',','.'))", { v: { vOran: '0,5' } }],
    ['H11', "$(vD('Açık'))", { v: { vD: 'Sum({<Durum={$1}>} Tutar)' } }],
    ['I4', 'Sum(Tutar)', { boyut: ['Tip'], ham: { toplamTuru: 'Sum' } }], ['I4', 'Sum(Kar)/Sum(Ciro)', { boyut: ['Tip'] }], ['I4', 'Sum(Tutar)/1000', { boyut: ['Tip'], ham: { toplamTuru: 'Sum' } }],
    ['I5', 'Sum(Kar)/Sum(Ciro)', { ham: { bicim: '0%' } }], ['I5', 'Sum(Kar)/Sum(Ciro)*100', { ham: { bicim: "0,0'%'" } }], ['I5', 'Sum(Kar*100)', { ham: { bicim: '0,0' } }],
  ])('%s çıkmaz: %s', (...r) => expect(bul(...(r as [string, string, O?]))).toBeUndefined());
});

it('E13 E11 ile çakışmaz; E14 yalnız aynı dönemde; E16 boş bilgisi yoksa Bilgi', () => {
  expect(bul('E11', 'Sum({<Ay={$(=Max(Ay)-1)}>} Tutar)')).toBeDefined();
  expect(bul('E16', "Sum({<Durum-={'İptal'}>} Tutar)")!.onem).toBe('uyari');
  expect(bul('E16', "Sum({<Kanal-={'x'}>} Tutar)")!.onem).toBe('bilgi');
  expect(bul('E16', "Sum({<Kanal-={'x'}>} Tutar)", { model: null })!.onem).toBe('bilgi');
});

it('E13: adı takvim olmayan hareket tablosunda yalnız sade dönem alanları sayılır', () => {
  const m: Model = { tablolar: [{ ad: 'Hareket', satir: N }], alanlar: [a('Yil', 3), a('YilAy', 36), a('Tarih', 900, 'Hareket', { tarih: 'tarih' }), a('VadeTarihi', 900, 'Hareket', { tarih: 'tarih' }), ...['Tutar', 'Kar', 'Ciro', 'Adet', 'Tip', 'Durum'].map((x) => a(x, 5))] };
  expect(bul('E13', onceki, { model: m })!.oneri).toBe('{<Yil={$(=Max(Yil)-1)}, YilAy=>}');
});

it('H10: aynı ifade başka kuraldan da geçer, sözdizimi hatası ayrıca yazılmaz', () => {
  const s = calis('Sum(Tutar)*$(vOran)', { v: { vOran: '0,5' } }).bulgular;
  expect(s.filter((b) => b.kural === 'H10')).toHaveLength(1);
  expect(s.some((b) => b.kural === 'H1')).toBe(false);
  expect(bul('H10', 'Sum(Tutar)*$(vOran)', { v: { vOran: '0,5', DecimalSep: '.' } })).toBeUndefined();
});

it('I6: boş boyut gizliyse; boş yoksa ve ölçü aynı tablodaysa çıkmaz', () => {
  const g = (alan: string) => ({ nesne: { boyutlar: [{ alanlar: [alan], bosGizli: true }] } });
  expect(bul('I6', 'Sum(Tutar)', g('Durum'))).toBeDefined();
  expect(bul('I6', 'Sum(Tutar)', g('Ad'))).toBeDefined();
  expect(bul('I6', 'Sum(Tutar)', g('Tip'))).toBeUndefined();
  expect(bul('I6', 'Sum(Tutar)', { boyut: ['Durum'] })).toBeUndefined();
});

it('I7: geniş kayıt listesi I1 yerine yazılır; koşul varsa ya da boyut azsa çıkmaz', () => {
  const t = (n: number, kosul = false) => ({ tip: 'table', boyut: ['No', 'Tip', 'Durum', 'Kanal', 'Yil'].slice(0, n), nesne: { hesaplamaKosulu: kosul, kolon: 12 } });
  const k = (o: O) => calis('Sum(Tutar)', o).bulgular.map((b) => b.kural).filter((x) => x === 'I1' || x === 'I7');
  expect(k(t(5))).toEqual(['I7']);
  expect(k(t(4))).toEqual(['I1']);
  expect(k(t(5, true))).toEqual([]);
});

it('J6: anahtar iki yanda da tekrar ediyorsa ve boyut oradan geliyorsa', () => {
  const b = bul('J6', 'Sum(Tutar)', { boyut: ['Ad'] })!;
  expect(b.nesneId).toBe('alan:MusteriNo');
  expect(b.ilgili).toEqual(['n']);
  expect(bul('J6', 'Sum(Tutar)', { boyut: ['BuyukAd'] })).toBeUndefined();
  expect(bul('J6', 'Sum(Tutar)', { boyut: ['Tip'] })).toBeUndefined();
});

it('J8, J9, J10: yalnız kullanılan ve modelin bilgi verdiği alanda', () => {
  const s = calis('Count(distinct SubeKodu)+Count(distinct KanalKodu)+Max(IslemTarihi)+Max(KayitZamani)+Max(VadeTarihi)+Max(Seyrek)+Sum(Izin)').bulgular;
  const al = (k: string) => s.filter((b) => b.kural === k).map((b) => b.nesneId);
  expect(al('J8')).toEqual(['alan:IslemTarihi']);
  expect(al('J9')).toEqual(['alan:SubeKodu']);
  expect(al('J10')).toEqual(['alan:Seyrek']);
});

describe('düzeltmeler', () => {
  it('D1: öbür tablo küçükse Uyarı, büyükse ya da kayıt çoğalabiliyorsa Kritik', () => {
    expect(bul('D1', 'Sum(If(Yil=2026, Tutar))')!.onem).toBe('uyari');
    expect(bul('D1', 'Sum(Tutar*Oran)')!.onem).toBe('kritik');
    expect(bul('D1', "Sum(If(Ad='x', Tutar))")!.onem).toBe('kritik');
  });
  it('A1: <> koşulunda boş kayıt uyarısı', () => {
    expect(bul('A1', "Sum(If(Durum<>'İptal', Tutar))")!.aciklama).toContain('boş olan kayıtlar da atılır');
    expect(bul('A1', "Sum(If(Tip<>'1', Tutar))")!.aciklama).not.toContain('boş olan');
    expect(bul('A1', "Sum(If(Durum='Açık', Tutar))")!.aciklama).not.toContain('boş olan');
  });
  it('E7: -= bayrağı boş kaydı dışarıda bırakır', () => {
    const is = calis("Sum({<Durum-={'a'}, Tip={1}, Kanal={'b'}>} Tutar)").modelIsleri.find((x) => x.kural.includes('E7'));
    expect(is!.script).toContain("Len(Trim(Durum))>0 and not Match(Durum, 'a')");
  });
  it('D11 varsayılan ayarda kapalı', () => {
    expect(bul('D11', 'Max(Aggr(Sum(Tutar), BuyukNo))')).toBeUndefined();
  });
  it.each(['<', '<=', '>', '>='])('E10: %s araması bulgu değildir', (op) => expect(bul('E10', `Sum({<Tarih={"${op}$(=Max(Tarih))"}>} Tutar)`)).toBeUndefined());
});

it('yardımcılar', () => {
  expect([...disIslecler("Sum(A-B)*2+'x-y'")]).toEqual(['*', '+']);
  expect([...disIslecler('-5')]).toEqual([]);
  expect([...disIslecler('1e-5')]).toEqual([]);
  expect(baglam('Sum({<A={x', 9)).toMatchObject({ kume: true, tirnak: false });
  expect(baglam("Match(A, 'x", 11)).toMatchObject({ tirnak: true });
  expect(baglam('RangeSum(1,x', 11).fn).toBe('rangesum');
  expect([yuzdeBicimi('0,0%'), yuzdeBicimi("0'%'"), yuzdeBicimi('0\\%')]).toEqual([true, false, false]);
});
