import { denetle, VARSAYILAN_AYAR } from '../src/kural/denetle';
import type { ModelAlani } from '../src/tipler';

const a = (ad: string, tablo = 'Hareket'): ModelAlani => ({ ad, farkli: 10, tablolar: [tablo] });
const MODEL = { sectionAccess: false, tablolar: [{ ad: 'Hareket', satir: 1e6 }, { ad: 'Urun', satir: 100 }], alanlar: [a('Tutar'), a('Kar'), a('Ciro'), a('No'), a('Durum'), a('Tip'), a('KpiAdi'), a('Grup', 'Urun')] };
const bul = (metin: string, limit = {}, v: Record<string, string> = { vS: '1' }) =>
  denetle(
    { nesneler: [{ id: 'n', tip: 'barchart', baslik: 'n', hiperkup: true, hesaplamaKosulu: true, kolon: 2, boyutlar: [{ alanlar: ['KpiAdi'] }], ifadeler: [{ yer: 'Ölçü', metin }] }], degiskenler: Object.entries(v).map(([ad, tanim]) => ({ ad, tanim })), anaOlculer: [], anaBoyutlar: [], yerImleri: [], model: MODEL },
    { ...VARSAYILAN_AYAR, limit: { ...VARSAYILAN_AYAR.limit, ...limit } },
  );
const a15 = (x: string, limit?: object, v?: Record<string, string>) => bul(x, limit, v).bulgular.filter((b) => b.kural === 'A15');
const oneri = (x: string, v?: Record<string, string>) => a15(x, {}, v)[0]?.oneriler?.[0];
const S = (d: string, alan = 'Durum', ne = 'Tutar', op = '=') => `Sum({<${alan}${op}{${d}}>} ${ne})`;

it.each([
  [`RangeSum(${S("'A'")}, ${S("'B'")})`, "Sum({<Durum={'A','B'}>} Tutar)"],
  [`RangeSum(${S("'A','C'", 'Durum', 'Tutar', '*=')}, ${S("'B'", 'Durum', 'Tutar', '*=')}, ${S('1', 'Tip')})`, "RangeSum(Sum({<Durum*={'A','C','B'}>} Tutar), Sum({<Tip={1}>} Tutar))"],
  [`RangeSum(RangeSum(${S('1', 'Tip')}, ${S('2', 'Tip')}), ${S('3', 'Tip')})/1000`, 'Sum({<Tip={1,2,3}>} Tutar)'],
  ["RangeMax(Max({<Tip={1}, Durum={'A'}>} Tutar), Max({<Durum={'A'}, Tip={1,2}>} Tutar))", "Max({<Tip={1,2}, Durum={'A'}>} Tutar)"],
  ["RangeSum(Count({<Tip={1}>} No), Count({<Tip={2}>} No))", 'Count({<Tip={1,2}>} No)'],
])('birleşir: %s', (x, y) => {
  expect(a15(x)).toHaveLength(1);
  expect(oneri(x)!.parcalar[0].metin).toBe(y);
  expect(oneri(x)!.uyari).toBe('Rakam aynı kalır.');
});
it('filtre alanı başka tablodaysa varsayım yazılır', () => {
  expect(oneri(`RangeSum(${S("'A'", 'Grup')}, ${S("'B'", 'Grup')})`)!.uyari).toContain('birden çok değerine bağlı değil');
});

it.each([
  ['RangeOnly(If(vS=1, Sum(Tutar)), If(vS=2, Count(No)))', "$(=If(vS=1, 'Sum(Tutar)', If(vS=2, 'Count(No)', 'Null()')))"],
  ['RangeSum(If(vS=1, Sum(Tutar), 0), If(vS=2, Sum(Kar)))*2', "($(=If(vS=1, 'Sum(Tutar)', If(vS=2, 'Sum(Kar)', '0'))))"],
])('koşula bağlı: %s', (x, y) => {
  expect(oneri(x)).toMatchObject({ parcalar: [{ metin: y }], uyari: expect.stringContaining('yalnız biri doğru') });
});
it('koşula bağlı: Aggr varsa Kritik; koşul boyuta bakıyorsa öneri yerine nedeni', () => {
  expect(a15('RangeOnly(If(vS=1, Sum(Tutar)), If(vS=2, Max(Aggr(Sum(Tutar), No))))')[0].onem).toBe('kritik');
  const b = a15("RangeSum(If(KpiAdi='Ciro', Sum(Ciro)), If(KpiAdi='Kar', Sum(Kar)))")[0];
  expect([b.oneriler, b.oneriYok]).toEqual([undefined, expect.stringContaining('satıra göre')]);
});

it('farklı hesaplar: sınırdan sonra; aynı tablodaki alanlar hazır kolon olur', () => {
  expect(a15('RangeSum(Sum(Tutar), Sum(Kar))')).toEqual([]);
  expect(a15('RangeSum(Sum(Tutar), Sum(Kar))', { rangeHesap: 2 })).toHaveLength(1);
  const c = bul("RangeSum(Sum({<Tip={1}>} Tutar), Sum({<Tip={1}>} Kar), Sum({<Tip={1}>} Ciro))");
  expect(c.modelIsleri.find((m) => m.kural.includes('A15'))).toMatchObject({ tur: 'Kolon', script: 'RangeSum(Tutar, Kar, Ciro) as [Yeni_Kolon]', not: expect.stringContaining('Sum({<Tip={1}>} [Yeni_Kolon])') });
  const b = a15("RangeMax(Sum(Tutar), Count(No), Max({<Durum={'A'}>} Kar))")[0];
  expect([b.oneriler, b.oneriYok]).toEqual([undefined, expect.stringContaining('birleştirilemiyor')]);
});

it('aynı değer iki toplamda da varsa birleştirilmez: bugünkü rakam onu iki kez sayıyor', () => {
  expect(a15(`RangeSum(${S("'A','B'")}, ${S("'B','C'")})`)).toEqual([]);
  expect(a15(`RangeSum(${S("'A','B'")}, ${S("'B','C'")}, ${S("'c'")})`)[0].oneriler?.[0].parcalar[0].metin).toBe(`RangeSum(${S("'A','B','c'")}, ${S("'B','C'")})`);
});

it.each([
  'RangeSum(Above(Sum(Tutar), 0, 12))', 'RangeSum(Above(Total Sum(Tutar), 0, RowNo(Total)), Sum(Tutar))', 'Sum(RangeSum(Tutar, Kar, Ciro))', 'RangeMax(Sum(Tutar), 0)', 'RangeSum(Tutar, Kar, Ciro)',
  "$(=RangeMax(Max(Tip), Max(No), Max(Kar)))", `RangeSum(${S('"A*"')}, ${S("'B'")})`, `RangeSum(${S("'A'")}, ${S("'B'", 'Durum', 'Kar')})`, `RangeSum(${S("'A'", 'Durum', 'Tutar', '-=')}, ${S("'B'", 'Durum', 'Tutar', '-=')})`,
  "RangeSum(Count(distinct {<Tip={1}>} No), Count(distinct {<Tip={2}>} No))", `RangeSum(${S("'$(vS)'")}, ${S("'B'")})`.replace('$(vS)', '$(=Max(Tip))'),
])('çıkmaz: %s', (x) => expect(a15(x)).toEqual([]));
